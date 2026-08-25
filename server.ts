import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { handleApiRequest } from './src/server/apiRouter';
import { initDataStore } from './src/server/dataStore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  initDataStore();
  const app = express();
  const PORT = 3000;

  // Defensive HTTP Security Headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https: blob:; connect-src 'self' http://localhost:* http://127.0.0.1:* https://generativelanguage.googleapis.com https://docs.googleapis.com https://www.googleapis.com;"
    );
    next();
  });

  app.use(express.json({ limit: '50mb' }));

  // Unified API Route Handler
  app.all('/api/*', async (req, res) => {
    try {
      const handled = await handleApiRequest(req, res);
      if (!handled) {
        res.status(404).json({ error: 'Endpoint não encontrado' });
      }
    } catch (err: any) {
      console.error('API Error:', err);
      res.status(500).json({ error: 'Internal Server Error', details: err.message });
    }
  });

  // Serve static / Vite in development or production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 YME Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
