import crypto from 'crypto';

const SERVER_SALT = process.env.AUTH_SECRET || 'yme_audit_secret_salt_2026_secure';

function verifySession(token?: string) {
  if (!token) return null;
  const cleanToken = token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim();

  if (cleanToken.startsWith('yme_') && cleanToken.includes('.')) {
    try {
      const parts = cleanToken.slice(4).split('.');
      if (parts.length === 2) {
        const [payloadB64, signature] = parts;
        const expectedSignature = crypto
          .createHmac('sha256', SERVER_SALT)
          .update(payloadB64)
          .digest('base64url');

        if (crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
          const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
          const authTime = new Date(payload.authenticatedAt).getTime();
          if (Date.now() - authTime < 30 * 24 * 60 * 60 * 1000) {
            return {
              token: cleanToken,
              role: payload.role,
              department: payload.department || undefined,
              period: payload.period || undefined,
              authenticatedAt: payload.authenticatedAt
            };
          }
        }
      }
    } catch {
      return null;
    }
  }
  return null;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    return res.end(JSON.stringify({ ok: true }));
  }

  try {
    const authHeader = req.headers?.authorization || req.headers?.Authorization;
    const session = verifySession(authHeader);

    if (!session) {
      res.statusCode = 401;
      return res.end(JSON.stringify({ error: 'Sessão inválida ou expirada.' }));
    }

    res.statusCode = 200;
    return res.end(JSON.stringify({ success: true, session }));
  } catch (err: any) {
    console.error('[Session Serverless Error]:', err);
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: 'Erro ao verificar sessão', details: err.message }));
  }
}
