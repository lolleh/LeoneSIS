/** Tiny typed API client with automatic token refresh. */

export interface Session {
  user: { id: string; username: string; email: string | null; role: 'admin' | 'teacher' | 'student' | 'parent'; fullName: string };
  school: { code: string; name: string; logoPath: string | null; primaryColor: string; secondaryColor: string; educationLevel?: string };
  student?: { id: string; admission_no: string; class_id: string; first_name: string; last_name: string } | null;
  guardian?: { id: string } | null;
}

let accessToken: string | null = localStorage.getItem('sis_access');
let refreshToken: string | null = localStorage.getItem('sis_refresh');

export function setTokens(access: string | null, refresh: string | null): void {
  accessToken = access;
  refreshToken = refresh;
  if (access) localStorage.setItem('sis_access', access); else localStorage.removeItem('sis_access');
  if (refresh) localStorage.setItem('sis_refresh', refresh); else localStorage.removeItem('sis_refresh');
}
export function getAccessToken(): string | null { return accessToken; }
export function getRefreshToken(): string | null { return refreshToken; }

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

let onUnauthorized: (() => void) | null = null;
export function setOnUnauthorized(cb: () => void): void { onUnauthorized = cb; }

async function tryRefresh(): Promise<boolean> {
  if (!refreshToken) return false;
  const res = await fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) return false;
  const data = await res.json();
  setTokens(data.accessToken, data.refreshToken);
  return true;
}

export async function api<T = any>(method: string, path: string, body?: unknown | FormData, retry = true): Promise<T> {
  const isForm = body instanceof FormData;
  const res = await fetch('/api' + path, {
    method,
    headers: {
      ...(body && !isForm ? { 'content-type': 'application/json' } : {}),
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });

  if (res.status === 401 && retry && refreshToken) {
    const ok = await tryRefresh();
    if (ok) return api<T>(method, path, body, false);
    setTokens(null, null);
    onUnauthorized?.();
    throw new ApiError(401, 'Session expired');
  }
  const text = await res.text();
  let json: any = {};
  try { json = text ? JSON.parse(text) : {}; } catch { /* non-json */ }
  if (!res.ok) throw new ApiError(res.status, json.error ?? `Request failed (${res.status})`);
  return json as T;
}
