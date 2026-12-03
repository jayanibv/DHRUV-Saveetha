import pg from 'pg';

const { DATABASE_URL, supabase_uri, host, port, database, user, supabase_db_password } = process.env;
const ssl = { rejectUnauthorized: false };
const connectionString = DATABASE_URL || supabase_uri;
const fields = host && port && database && user && supabase_db_password
  ? { host, port: Number(port), database, user, password: supabase_db_password }
  : null;

export const pool = connectionString || fields
  ? new pg.Pool({ ...(DATABASE_URL || !fields ? { connectionString } : fields), ssl, max: 5, connectionTimeoutMillis: 3000, query_timeout: 4000 })
  : null;

pool?.on('error', () => console.error('Supabase idle connection closed.'));
