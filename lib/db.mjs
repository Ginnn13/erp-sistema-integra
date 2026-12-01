import pg from "pg";

export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function pool() {
  if (!process.env.DATABASE_URL) throw new AppError("Configura DATABASE_URL para usar PostgreSQL.", 503);
  globalThis.integraPool ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    enableChannelBinding: true,
    connectionTimeoutMillis: 8000,
    statement_timeout: 12000,
  });
  return globalThis.integraPool;
}

export async function transaction(work) {
  const db = await pool().connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    db.release();
  }
}
