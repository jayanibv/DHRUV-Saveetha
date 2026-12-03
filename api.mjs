import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { pool } from './db.mjs';

export const entities = ['stations', 'legs', 'crates', 'custody_events', 'inventory_items',
  'consumption_log', 'people', 'field_parties', 'incidents', 'incident_events', 'sync_conflicts'];
const roles = ['LOGISTICS OFFICER', 'EXPEDITION LEADER', 'STATION MANAGER', 'TEAM MEMBER', 'MEDICAL OFFICER'];
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const sessions = new Set();
const lastSOS = new Map();
const secret = process.env.SESSION_SECRET || randomBytes(32);
const sign = value => createHmac('sha256', secret).update(value).digest('base64url');

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
}

async function body(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 131072) throw new RangeError('Request too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks));
}

function roleOf(req) {
  if (!secret) return null;
  const cookie = (req.headers.cookie || '').match(/(?:^|; )dhruv_session=([^;]+)/)?.[1];
  const [value, signature] = (cookie || '').split('.');
  if (!signature) return null;
  const expected = Buffer.from(sign(value));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const session = JSON.parse(Buffer.from(value, 'base64url'));
    return session.exp > Date.now() && roles.includes(session.role) ? session.role : null;
  } catch {
    return null;
  }
}

function canWrite(role, table, data, old) {
  if (table === 'stations' || table === 'sync_conflicts') return false;
  if (table === 'legs' && (data.status === 'APPROVED' || old?.status === 'APPROVED')) return role === 'EXPEDITION LEADER';
  if (table === 'incidents' && ['ACKNOWLEDGED', 'RESOLVED'].includes(data.status)) {
    return ['EXPEDITION LEADER', 'STATION MANAGER'].includes(role);
  }
  return true;
}

function visible(role, table, row) {
  if (table !== 'people' || ['EXPEDITION LEADER', 'MEDICAL OFFICER'].includes(role)) return row;
  const { bloodGroup, emergencyContact, medicalHistory, ...data } = row.data;
  return { ...row, data };
}

async function snapshot(client, expedition, since, role) {
  const changes = [];
  let cursor = BigInt(since);
  for (const table of entities) {
    const result = await client.query(`SELECT id, version, deleted, data, cursor, updated_at
      FROM dhruv.${table} WHERE expedition_id=$1 AND cursor>$2 ORDER BY cursor`, [expedition, since]);
    for (const row of result.rows) {
      if (BigInt(row.cursor) > cursor) cursor = BigInt(row.cursor);
      changes.push({ table, ...visible(role, table, row) });
    }
  }
  return { changes, cursor: String(cursor) };
}

async function withExpedition(slug, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(26062)');
    const result = await client.query('SELECT id FROM dhruv.expeditions WHERE slug=$1', [slug]);
    if (!result.rowCount) throw new RangeError('Unknown expedition');
    const data = await work(client, result.rows[0].id);
    await client.query('COMMIT');
    return data;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function push(client, expedition, operations, role) {
  const accepted = [];
  const conflicts = [];
  const rejected = [];
  for (const { table, id, expectedVersion, data } of operations) {
    const existing = (await client.query(`SELECT version, data FROM dhruv.${table}
      WHERE id=$1 AND expedition_id=$2 FOR UPDATE`, [id, expedition])).rows[0];
    if (!canWrite(role, table, data, existing?.data)) {
      rejected.push(id);
      continue;
    }
    if (existing && existing.version !== expectedVersion &&
        (table === 'inventory_items' || table === 'crates')) {
      conflicts.push({ id, table, local: data, remote: existing.data, version: existing.version });
      await client.query(`INSERT INTO dhruv.sync_conflicts (id, expedition_id, data)
        VALUES (gen_random_uuid(), $1, $2)`, [expedition, conflicts.at(-1)]);
      continue;
    }
    const result = await client.query(`INSERT INTO dhruv.${table} (id, expedition_id, data)
      VALUES ($1,$2,$3) ON CONFLICT (id) DO UPDATE
      SET data=dhruv.${table}.data || EXCLUDED.data, version=dhruv.${table}.version+1,
          updated_at=clock_timestamp(), cursor=nextval('dhruv.change_cursor')
      WHERE dhruv.${table}.expedition_id=EXCLUDED.expedition_id RETURNING version`, [id, expedition, data]);
    if (result.rowCount) accepted.push({ id, version: result.rows[0].version });
    else rejected.push(id);
  }
  return { accepted, conflicts, rejected };
}

export async function api(req, res, url) {
  const path = url.pathname;
  if (req.headers['sec-fetch-site'] === 'cross-site' ||
      (req.headers.origin && req.headers.origin !== url.origin)) return send(res, 403, { error: 'Origin denied' });
  if (path === '/api/login' && req.method === 'POST') {
    if (!secret) return send(res, 503, { error: 'Session secret missing' });
    try {
      const { role, pin } = await body(req);
      if (!roles.includes(role) || pin !== '26062') return send(res, 401, { error: 'Invalid demo login' });
      const value = Buffer.from(JSON.stringify({ role, exp: Date.now() + 8 * 3600000 })).toString('base64url');
      res.setHeader('Set-Cookie', `dhruv_session=${value}.${sign(value)}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=28800${url.protocol === 'https:' ? '; Secure' : ''}`);
      return send(res, 200, { role });
    } catch {
      return send(res, 400, { error: 'Invalid login payload' });
    }
  }
  const role = roleOf(req);
  if (!role) return send(res, 401, { error: 'Sign in required' });
  if (!pool) return send(res, 503, { error: 'Database not configured' });
  const slug = url.searchParams.get('expedition') || 'antarctic';
  try {
    if (req.method === 'GET' && path === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
      res.write('event: change\ndata: ready\n\n');
      sessions.add(res);
      const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 15000);
      res.on('close', () => { clearInterval(heartbeat); sessions.delete(res); });
      return;
    }
    if (req.method === 'GET' && ['/api/bootstrap', '/api/changes', '/api/report'].includes(path)) {
      const since = path === '/api/changes' ? url.searchParams.get('since') || '0' : '0';
      if (!/^\d{1,18}$/.test(since)) return send(res, 400, { error: 'Invalid cursor' });
      return send(res, 200, await withExpedition(slug, (client, id) => snapshot(client, id, since, role)));
    }
    if (req.method === 'POST' && ['/api/sync', '/api/sos'].includes(path)) {
      const { operations } = await body(req);
      if (!Array.isArray(operations) || !operations.length || operations.length > 30 ||
          operations.some(op => !op || !entities.includes(op.table) || !uuid.test(op.id) ||
            !Number.isSafeInteger(op.expectedVersion) || op.expectedVersion < 0 ||
            !op.data || typeof op.data !== 'object' || Array.isArray(op.data))) {
        return send(res, 400, { error: 'Invalid operation batch' });
      }
      if (operations.some(op => op.table === 'incidents' && op.expectedVersion === 0)) {
        const key = req.socket.remoteAddress;
        if (Date.now() - (lastSOS.get(key) || 0) < 3000) return send(res, 429, { error: 'SOS rate limited' });
        lastSOS.set(key, Date.now());
      }
      const result = await withExpedition(slug, async (client, id) => {
        const outcome = await push(client, id, operations, role);
        const { cursor } = await snapshot(client, id, '0', role);
        return { ...outcome, cursor };
      });
      if (result.accepted.length) for (const session of sessions) session.write('event: change\ndata: updated\n\n');
      return send(res, 200, result);
    }
    return send(res, 404, { error: 'Unknown endpoint' });
  } catch (error) {
    return error instanceof SyntaxError || error instanceof RangeError
      ? send(res, 400, { error: 'Invalid request' })
      : send(res, 503, { error: 'Database unavailable' });
  }
}
