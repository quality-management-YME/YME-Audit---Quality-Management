import crypto from 'crypto';
import type { UserRole, DepartmentName, AuditPeriod, UserSession } from '../types.ts';

const SERVER_SALT = process.env.AUTH_SECRET || 'yme_audit_secret_salt_2026_secure';

// In-memory active session tokens map (token -> session)
const activeSessions = new Map<string, UserSession>();

/**
 * Extracts clean first and last alphanumeric character of a department string
 */
function getDeptCleanChars(dept: string): { first: string; last: string } {
  const clean = dept.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean) return { first: 'x', last: 'x' };
  return {
    first: clean[0],
    last: clean[clean.length - 1]
  };
}

/**
 * Calculates hash of a string with server salt
 */
export function hashPassword(plain: string): string {
  return crypto.createHash('sha256').update(plain.trim().toLowerCase() + SERVER_SALT).digest('hex');
}

/**
 * Validates credentials on the backend.
 * Passwords rules:
 * - Editor: "editor" ou "admin"
 * - Auditado: "ao" + 1.ª e última letra do dept (ex.: Digital Development -> aodt) ou "auditado"
 * - Auditor: "at" + 1.ª e última letra do dept (ex.: Digital Development -> atdt) ou "auditor" ou "qm"
 */
export function validateCredentials(
  role: UserRole,
  password: string,
  department?: DepartmentName
): boolean {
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

/**
 * Creates a new authenticated session token (Stateless HMAC-SHA256 signed)
 */
export function createSession(
  role: UserRole,
  department?: DepartmentName,
  period?: AuditPeriod
): UserSession {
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
  const session: UserSession = {
    token,
    role,
    department,
    period,
    authenticatedAt: payload.authenticatedAt
  };

  activeSessions.set(token, session);
  return session;
}

/**
 * Verifies if a session token is valid and active (Supports both stateless verification and memory lookup)
 */
export function verifySession(token?: string): UserSession | null {
  if (!token) return null;
  const cleanToken = token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim();

  // 1. Check in-memory fast cache
  const cached = activeSessions.get(cleanToken);
  if (cached) return cached;

  // 2. Stateless HMAC verification for serverless multi-instance parity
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
          
          // Expiration check (sessions valid for 30 days)
          const authTime = new Date(payload.authenticatedAt).getTime();
          if (Date.now() - authTime < 30 * 24 * 60 * 60 * 1000) {
            const session: UserSession = {
              token: cleanToken,
              role: payload.role,
              department: payload.department || undefined,
              period: payload.period || undefined,
              authenticatedAt: payload.authenticatedAt
            };
            activeSessions.set(cleanToken, session);
            return session;
          }
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Invalidates a session token
 */
export function revokeSession(token?: string): boolean {
  if (!token) return false;
  const cleanToken = token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim();
  activeSessions.delete(cleanToken);
  return true;
}

/**
 * Checks permissions for specific actions
 */
export function checkPermission(
  session: UserSession | null,
  action: 'reset_all' | 'reset_audit' | 'import_data' | 'edit_objective' | 'audit_evaluate' | 'submit_evidence' | 'view_operational_dashboard',
  targetDept?: DepartmentName
): boolean {
  if (!session) return false;

  // Editor has full administrative rights
  if (session.role === 'Editor') {
    return true;
  }

  // Reset and import are STRICTLY Editor only
  if (action === 'reset_all' || action === 'reset_audit' || action === 'import_data' || action === 'edit_objective') {
    return false;
  }

  // Operational dashboard is Auditor and Editor only
  if (action === 'view_operational_dashboard') {
    return session.role === 'Auditor';
  }

  // Audit evaluation is Auditor only (and matches department if specified)
  if (action === 'audit_evaluate') {
    if (session.role !== 'Auditor') return false;
    if (targetDept && session.department && session.department !== targetDept) return false;
    return true;
  }

  // Evidence submission is Auditado only (and strictly matches department)
  if (action === 'submit_evidence') {
    if (session.role !== 'Auditado') return false;
    if (targetDept && session.department && session.department !== targetDept) return false;
    return true;
  }

  return false;
}
