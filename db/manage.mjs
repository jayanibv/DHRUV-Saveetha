import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pool } from '../db.mjs';

const stableId = key => {
  const hex = createHash('sha256').update(key).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

async function seed(client) {
  const source = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const { runInNewContext } = await import('node:vm');
  const declarations = source.slice(0, source.indexOf('  function openDB'));
  const data = runInNewContext(declarations + '\n return initial();\n})()');
  for (const slug of ['antarctic', 'arctic']) {
    const arctic = slug === 'arctic';
    const expedition = stableId(slug);
    const stations = arctic ? ['Himadri', 'Ny-Alesund'] : ['Maitri', 'Bharati'];
    await client.query('INSERT INTO dhruv.expeditions (id, slug, name) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
      [expedition, slug, arctic ? 'Arctic / Summer mission' : 'Antarctic / 44th expedition']);
    const rows = {
      stations: stations.map(name => ({ name })),
      crates: data.crates.filter(crate => stations.includes(crate.destination)),
      inventory_items: data.inventory.filter(item => stations.includes(item.station)),
      people: data.people.filter((_, index) => arctic === (index % 3 === 2))
        .map(person => arctic ? { ...person, location: 'Himadri Station' } : person),
      legs: arctic ? [{ from: 'Longyearbyen', to: 'Ny-Alesund', asset: 'Station transfer', status: 'PLANNED', date: '2026-12-24', load: 35 }] : data.legs,
      incidents: arctic ? [] : data.incidents,
    };
    for (const [table, values] of Object.entries(rows)) {
      if (!values.length) continue;
      const records = values.map((value, index) => ({ id: stableId(`${slug}/${table}/${value.id || index}`), data: value }));
      await client.query(`INSERT INTO dhruv.${table} (id, expedition_id, data)
        SELECT id, $1, data FROM jsonb_to_recordset($2) AS record(id uuid, data jsonb)
        ON CONFLICT DO NOTHING`, [expedition, JSON.stringify(records)]);
    }
  }
}

try {
  if (!pool) throw new Error('Missing database configuration');
  if (process.argv[2] === 'setup') {
    await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  } else if (process.argv[2] === 'seed') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(26062)');
      await seed(client);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } else {
    throw new Error('Unknown database task');
  }
  console.log('DHRUV database task complete.');
} catch (error) {
  console.error('DHRUV database task failed:', error.code || error.name);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
