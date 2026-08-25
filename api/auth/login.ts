import crypto from 'crypto';

const SERVER_SALT = process.env.AUTH_SECRET || 'yme_audit_secret_salt_2026_secure';

function getDeptCleanChars(dept: string): { first: string; last: string } {
  const clean = (dept || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean) return { first: 'x', last: 'x' };
  return {
    first: clean[0],
    last: clean[clean.length - 1]
  };
}

function validateCredentials(role: string, password: string, department?: string): boolean {
  if (!password || typeof password !== 'string') return false;
  const cleanPass = password.trim().toLowerCase();

  if (role === 'Editor') {
    return cleanPass === 'editor' || cleanPass === 'admin';
  }

  if (role === 'Auditor') {
    if (cleanPass === 'auditor' || cleanPass === 'qm' || cleanPass === 'at') {
      return true;
    }
    if (department) {
      const { first, last } = getDeptCleanChars(department);
      if (cleanPass === `at${first}${last}` || cleanPass === `auditor${first}${last}`) {
        return true;
      }
    }
  }

  if (role === 'Auditado') {
    if (cleanPass === 'auditado' || cleanPass === 'ao') {
      return true;
    }
    if (department) {
      const { first, last } = getDeptCleanChars(department);
      if (cleanPass === `ao${first}${last}` || cleanPass === `auditado${first}${last}`) {
        return true;
      }
    }
  }

  return false;
}

function createSession(role: string, department?: string, period?: string) {
  const payload = {
    role,
    department: department || null,
    period: period || null,
    authenticatedAt: new Date().toISOString(),
    nonce: crypto.randomBytes(8).toString('hex')
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SERVER_SALT)
    .update(payloadB64)
    .digest('base64url');

  const token = `yme_${payloadB64}.${signature}`;
  return {
    token,
    role,
    department: department || undefined,
    period: period || undefined,
    authenticatedAt: payload.authenticatedAt
  };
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

  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: 'Method Not Allowed' }));
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    } else if (!body || typeof body !== 'object') {
      body = await new Promise((resolve) => {
        let b = '';
        req.on('data', (c: any) => (b += c));
        req.on('end', () => {
          try {
            resolve(JSON.parse(b || '{}'));
          } catch {
            resolve({});
          }
        });
        setTimeout(() => {
          try {
            resolve(JSON.parse(b || '{}'));
          } catch {
            resolve({});
          }
        }, 200);
      });
    }

    const { role, password, department, period } = body || {};

    if (!role || !password) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: 'Role e palavra-passe são obrigatórios.' }));
    }

    const isValid = validateCredentials(role, password, department);
    if (!isValid) {
      res.statusCode = 401;
      return res.end(JSON.stringify({ error: 'Credenciais inválidas para o perfil selecionado.' }));
    }

    const session = createSession(role, department, period);
    res.statusCode = 200;
    return res.end(JSON.stringify({ success: true, session }));
  } catch (err: any) {
    console.error('[Login Serverless Error]:', err);
    res.statusCode = 500;
    return res.end(
      JSON.stringify({ error: 'Erro interno no servidor de autenticação', details: err.message })
    );
  }
}
