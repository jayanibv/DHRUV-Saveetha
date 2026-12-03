import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { handleRequest } from './server.mjs';
import { pool } from './db.mjs';

const require = createRequire(import.meta.url);

test('QR raster decodes, and PDF with a table and QR produces a PDF', () => {
  const qrcode = require('./vendor/qrcode.js');
  const decode = require('./vendor/jsQR.js');
  const { jsPDF } = require('./vendor/jspdf.umd.min.js');
  const { applyPlugin } = require('./vendor/jspdf.plugin.autotable.min.js');
  const payload = 'DHRUV:DHR-26-001';
  const qr = qrcode(0, 'M');
  qr.addData(payload);
  qr.make();
  const size = qr.getModuleCount();
  const scale = 5;
  const width = (size + 8) * scale;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < size * scale; y++) for (let x = 0; x < size * scale; x++) {
    if (!qr.isDark(Math.floor(y / scale), Math.floor(x / scale))) continue;
    const offset = ((y + 4 * scale) * width + x + 4 * scale) * 4;
    pixels.fill(0, offset, offset + 3);
  }
  assert.equal(decode(pixels, width, width)?.data, payload);
  applyPlugin(jsPDF);
  const pdf = new jsPDF();
  pdf.autoTable({ head: [['Crate', 'Status']], body: [[payload, 'Packed']] });
  pdf.addImage({ imageData: { data: pixels, width, height: width }, format: 'RGBA', x: 10, y: 60, w: 30, h: 30 });
  assert.match(pdf.output(), /^%PDF/);
});

test('local app, private files, auth, SSE and optional seeded database', async () => {
  const server = createServer(handleRequest).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const fetchPath = (path, options) => fetch(url + path, options);
  try {
    assert.match(await (await fetchPath('/')).text(), /Voyage|DHRUV/);
    for (const path of ['/.env', '/db.mjs', '/db/schema.sql', '/api.mjs']) assert.equal((await fetchPath(path)).status, 404);
    for (const path of ['/app.js', '/sw.js', '/vendor/qrcode.js', '/vendor/jsQR.js',
      '/vendor/jspdf.umd.min.js', '/vendor/jspdf.plugin.autotable.min.js']) assert.equal((await fetchPath(path)).status, 200);
    assert.equal((await fetchPath('/api/bootstrap')).status, 401);
    const login = (role, pin, origin) => fetchPath('/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
      body: JSON.stringify({ role, pin })
    });
    assert.equal((await login('TEAM MEMBER', 'invalid')).status, 401);
    assert.equal((await login('TEAM MEMBER', '26062', 'https://example.invalid')).status, 403);
    const signedIn = await login('TEAM MEMBER', '26062');
    assert.equal(signedIn.status, 200);
    const headers = { Cookie: signedIn.headers.get('Set-Cookie').split(';')[0] };
    const health = await (await fetchPath('/api/health')).json();
    if (process.env.DHRUV_TEST_LIVE) assert.equal(health.database, 'reachable');
    if (health.database !== 'reachable') return;
    const same = path => fetchPath('/api/' + path, { headers });
    const totals = {};
    for (const slug of ['arctic','antarctic']) {
      const response = await same('bootstrap?expedition=' + slug);
      assert.equal(response.status, 200);
      const result = await response.json();
      totals[slug] = result.changes;
      const delta = await same(`changes?expedition=${slug}&since=${result.cursor}`);
      assert.equal(delta.status, 200);
      assert.deepEqual((await delta.json()).changes, []);
      assert.equal((await same('report?expedition=' + slug)).status, 200);
    }
    const rows = Object.values(totals).flat();
    assert.ok(rows.filter(r => r.table === 'crates').length >= 60);
    assert.ok(rows.filter(r => r.table === 'people').length >= 35);
    assert.deepEqual(totals.arctic.filter(r => r.table === 'stations').map(r => r.data.name).sort(), ['Himadri','Ny-Alesund']);
    const leg = totals.antarctic.find(r => r.table === 'legs');
    const denied = await fetchPath('/api/sync', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ operations: [{ table: 'legs', id: leg.id, expectedVersion: leg.version, data: { status: 'APPROVED' } }] })
    });
    assert.equal(denied.status, 200);
    assert.deepEqual((await denied.json()).rejected, [leg.id]);
    const events = await same('events');
    assert.equal(events.status, 200);
    const reader = events.body.getReader();
    assert.match(Buffer.from((await reader.read()).value).toString(), /event: change/);
    await reader.cancel();
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await pool?.end();
  }
});
