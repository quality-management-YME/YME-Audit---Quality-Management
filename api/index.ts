import { handleApiRequest } from '../src/server/apiRouter.ts';
import { initDataStore, syncDataStoreWithDb } from '../src/server/dataStore.ts';
import { isDatabaseConfigured } from '../src/server/db.ts';

let isInitialized = false;

export default async function handler(req: any, res: any) {
  // Defensive security headers
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    return res.end(JSON.stringify({ ok: true }));
  }

  // Cold-start initialization
  if (!isInitialized) {
    initDataStore();
    isInitialized = true;
  }

  // Fast-path: Authentication endpoints never need to wait for DB sync
  const isAuthRoute = (req.url || '').includes('/auth/') || (req.url || '').includes('__path=auth');
  if (!isAuthRoute && isDatabaseConfigured()) {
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
      res.end(JSON.stringify({ error: `Endpoint não encontrado: ${req.method} ${req.url}` }));
    }
  } catch (err: any) {
    console.error('[Vercel Serverless API Error]:', err);
    if (!res.writableEnded) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: 'Erro interno no servidor',
          details: err?.message || String(err)
        })
      );
    }
  }
}
