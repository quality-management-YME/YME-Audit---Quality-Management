import { UserRole, DepartmentName, AuditPeriod, UserSession } from '../types';

// Strictly in-memory token storage: resets on page refresh/reopen, guaranteeing Login screen on every entry
let memoryAuthToken: string | null = null;

export function getStoredToken(): string | null {
  return memoryAuthToken;
}

export function setStoredToken(token: string | null) {
  memoryAuthToken = token;
}

export function clearStoredToken() {
  memoryAuthToken = null;
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('yme_auth_token_v2');
      localStorage.removeItem('yme_auth_token');
      sessionStorage.removeItem('yme_auth_token_v2');
      sessionStorage.removeItem('yme_auth_token');
    }
  } catch {}
}

// Ensure no stale persistent storage on module load
clearStoredToken();

/**
 * Perform login via backend API
 */
export async function loginApi(
  role: UserRole,
  password: string,
  department?: DepartmentName,
  period?: AuditPeriod
): Promise<{ success: boolean; session?: UserSession; error?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, password, department, period })
    });

    const text = await res.text();
    let data: any = {};
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text || `HTTP ${res.status} ${res.statusText}` };
    }

    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Credenciais inválidas.' };
    }

    if (data.session?.token) {
      setStoredToken(data.session.token);
    }
    return { success: true, session: data.session };
  } catch (err: any) {
    console.error('Login network error:', err);
    return { success: false, error: 'Falha na comunicação com o servidor de autenticação (' + (err.message || 'Erro de rede') + ').' };
  }
}

/**
 * Fetch current user session from backend
 */
export async function fetchSessionApi(): Promise<UserSession | null> {
  const token = getStoredToken();
  if (!token) return null;

  try {
    const res = await fetch('/api/auth/session', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      clearStoredToken();
      return null;
    }
    const data = await res.json();
    return data.session || null;
  } catch {
    return null;
  }
}

/**
 * Logout via backend API
 */
export async function logoutApi(): Promise<void> {
  const token = getStoredToken();
  if (token) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {}
  }
  clearStoredToken();
}
