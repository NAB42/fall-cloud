import pg from 'pg';
import { config } from './config.js';

const { Pool } = pg;
let pool;

export function getPool() {
  if (!config().databaseUrl) return null;
  if (!pool) {
    const current = config();
    pool = new Pool({
      connectionString: current.databaseUrl,
      ssl: current.databaseSsl ? { rejectUnauthorized: false } : undefined
    });
  }
  return pool;
}

export async function query(text, values) {
  const currentPool = getPool();
  if (!currentPool) throw new Error('DATABASE_URL is not configured');
  return currentPool.query(text, values);
}
