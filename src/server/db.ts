import pgPkg from 'pg';
const Pool = (pgPkg as any)?.Pool || (pgPkg as any)?.default?.Pool || pgPkg;

let pool: any = null;
let isInitialized = false;

/**
 * Checks if a PostgreSQL database URL is configured in environment
 */
export function isDatabaseConfigured(): boolean {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
  return Boolean(dbUrl && dbUrl.trim().length > 0);
}

/**
 * Gets or initializes the PostgreSQL connection pool safely
 */
export function getDbPool(): any {
  if (!isDatabaseConfigured()) {
    return null;
  }

  if (!pool && Pool) {
    try {
      const connectionString = (process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || '').trim();

      pool = new Pool({
        connectionString,
        ssl: connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000
      });
      pool.on('error', (err: any) => {
        console.error('[Database Pool Error (Handled)]:', err?.message || String(err));
      });
    } catch (err) {
      console.error('[Database] Failed to instantiate pool:', err);
      return null;
    }
  }

  return pool;
}

/**
 * Ensures the yme_data_store and yme_sessions tables exist
 */
export async function initDbSchema(): Promise<boolean> {
  const p = getDbPool();
  if (!p) return false;

  if (isInitialized) return true;

  try {
    const client = await p.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS yme_data_store (
          key VARCHAR(64) PRIMARY KEY,
          data JSONB NOT NULL,
          version INT NOT NULL DEFAULT 1,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS yme_revoked_sessions (
          token_hash VARCHAR(128) PRIMARY KEY,
          revoked_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );
      `);

      isInitialized = true;
      console.log('[Database] PostgreSQL schema initialized successfully.');
      return true;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[Database] Failed to initialize PostgreSQL schema:', err);
    return false;
  }
}

/**
 * Loads a JSON state document from PostgreSQL
 */
export async function loadStateFromDb(key = 'main_store'): Promise<{ data: any; version: number } | null> {
  const p = getDbPool();
  if (!p) return null;

  try {
    await initDbSchema();
    const res = await p.query('SELECT data, version FROM yme_data_store WHERE key = $1', [key]);
    if (res.rows.length === 0) {
      return null;
    }
    return {
      data: res.rows[0].data,
      version: res.rows[0].version
    };
  } catch (err) {
    console.error(`[Database] Error loading state for key "${key}":`, err);
    return null;
  }
}

/**
 * Saves a JSON state document to PostgreSQL with optimistic locking to prevent lost updates
 */
export async function saveStateToDb(
  key = 'main_store',
  data: any,
  expectedVersion?: number
): Promise<{ success: boolean; newVersion: number }> {
  const p = getDbPool();
  if (!p) return { success: false, newVersion: 0 };

  try {
    await initDbSchema();
    const client = await p.connect();
    try {
      if (expectedVersion !== undefined && expectedVersion > 0) {
        // Optimistic locking update
        const updateRes = await client.query(
          `UPDATE yme_data_store
           SET data = $1, version = version + 1, updated_at = CURRENT_TIMESTAMP
           WHERE key = $2 AND version = $3
           RETURNING version;`,
          [JSON.stringify(data), key, expectedVersion]
        );

        if (updateRes.rows.length > 0) {
          return { success: true, newVersion: updateRes.rows[0].version };
        }
      }

      // Upsert fallback
      const upsertRes = await client.query(
        `INSERT INTO yme_data_store (key, data, version, updated_at)
         VALUES ($1, $2, 1, CURRENT_TIMESTAMP)
         ON CONFLICT (key)
         DO UPDATE SET data = $2, version = yme_data_store.version + 1, updated_at = CURRENT_TIMESTAMP
         RETURNING version;`,
        [key, JSON.stringify(data)]
      );

      return { success: true, newVersion: upsertRes.rows[0].version };
    } finally {
      client.release();
    }
  } catch (err) {
    console.error(`[Database] Error saving state for key "${key}":`, err);
    return { success: false, newVersion: 0 };
  }
}
