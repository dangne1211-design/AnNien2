import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

const { Pool } = pg;

declare global {
  // eslint-disable-next-line no-var
  var _postgresPool: pg.Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 25000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const TRANSIENT_PG_CODES = new Set([
  '57P01', // admin_shutdown (e.g. scale-to-zero / restart)
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now (database starting up)
  '08000', // connection_exception
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  '40001', // serialization_failure
  '40P01', // deadlock_detected
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ECONNREFUSED',
  'ENOTFOUND',
]);

function isTransientDbError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: string; message?: string; cause?: unknown };
  if (errObj.code && TRANSIENT_PG_CODES.has(String(errObj.code))) {
    return true;
  }
  const msg = String(errObj.message ?? '').toLowerCase();
  if (
    msg.includes('connection terminated') ||
    msg.includes('connection reset') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('econnrefused') ||
    msg.includes('timeout exceeded when trying to connect') ||
    msg.includes('database system is starting up') ||
    msg.includes('client has encountered a connection error') ||
    msg.includes('socket hang up')
  ) {
    return true;
  }
  if (errObj.cause && errObj.cause !== error) {
    return isTransientDbError(errObj.cause);
  }
  return false;
}

export async function withDbRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && isTransientDbError(error)) {
        const delayMs = 350 * (attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

const pool = createPool();
export const db = drizzle(pool, { schema });
