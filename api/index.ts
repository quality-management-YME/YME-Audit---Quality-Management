import { handleApiRequest } from '../src/server/apiRouter.ts';
import { initDataStore, syncDataStoreWithDb } from '../src/server/dataStore.ts';
import { isDatabaseConfigured } from '../src/server/db.ts';

let isInitialized = false;

export default async function handler(req: any, res: any) {
  // Set defensive security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // Cold-start initialization
  if (!isInitialized) {
    initDataStore();
    isInitialized = true;
  }

  // If database is configured, sync latest persistent state on request
  if (isDatabaseConfigured()) {
    try {
      await syncDataStoreWithDb();
    } catch (dbErr) {
      console.error('[Vercel DB Sync Warning]:', dbErr);
    }
  }

  try {
    const handled = await handleApiRequest(req, res);
    if (!handled && !res.writableEnded) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Endpoint não encontrado' }));
    }
  } catch (err: any) {
    console.error('[Vercel API Error]:', err);
    if (!res.writableEnded) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Internal Server Error', details: err.message }));
    }
  }
}
