import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';
import { requireInput } from './input.mjs';

export function database(connectionString) {
  requireInput(connectionString, 'Configure DATABASE_URL no .env do CRM.');
  const url = new URL(connectionString);
  if (url.hostname.endsWith('.neon.tech')) {
    url.searchParams.set('sslmode', 'verify-full');
  }
  const pool = new pg.Pool({
    connectionString: url.href,
    max: 4,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 10_000
  });
  pool.on('error', () => console.error('Conexão ociosa com o banco encerrada.'));
  return pool;
}

export async function transaction(pool, work) {
  const connection = await pool.connect();
  let broken;
  try {
    await connection.query('BEGIN');
    const result = await work(connection);
    await connection.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await connection.query('ROLLBACK');
    } catch (rollbackError) {
      broken = rollbackError;
    }
    throw error;
  } finally {
    connection.release(broken);
  }
}

export async function migrate(pool) {
  const folder = new URL('../migrations/', import.meta.url);
  const migrations = (await readdir(folder)).filter(name => name.endsWith('.sql')).sort();
  await transaction(pool, async db => {
    await db.query('SELECT pg_advisory_xact_lock(41326, 1)');
    await db.query('CREATE TABLE IF NOT EXISTS sales_migrations (name text PRIMARY KEY)');
    const applied = new Set((await db.query('SELECT name FROM sales_migrations')).rows.map(item => item.name));
    for (const filename of migrations) {
      const migration = filename.slice(0, -4);
      if (applied.has(migration)) continue;
      await db.query(await readFile(new URL(filename, folder), 'utf8'));
      await db.query('INSERT INTO sales_migrations VALUES ($1)', [migration]);
    }
  });
}

export async function row(db, sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
