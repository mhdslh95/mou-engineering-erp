// Session handling for the web app.
//
// Token storage (see docs/phase-1/web-login.md): the access token lives in
// memory only, and the refresh token never reaches JavaScript at all — it is
// an HttpOnly cookie set by the API. Only the session id, scope and user
// summary are kept in sessionStorage for display/restore bookkeeping; no
// credential is stored in localStorage or sessionStorage.
export interface SessionUser { id: string; legalEntityId: string; actorId: string; email: string; totpEnabled: boolean; }
export interface Session {
  sessionId: string;
  scope: 'full' | 'totp_enrolment';
  accessToken: string;
  user: SessionUser;
  totpSecret?: string;
  otpauthUrl?: string;
}

const STORAGE_KEY = 'mou-erp-session';
const DEVICE_KEY = 'mou-erp-device-id';
let current: Session | null = null;
const listeners = new Set<(session: Session | null) => void>();

export function onSessionChange(listener: (session: Session | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function emit() { for (const listener of listeners) listener(current); }

export function getSession(): Session | null { return current; }
export function getAccessToken(): string | null { return current?.accessToken ?? null; }

export function setSession(session: Session | null): void {
  current = session;
  try {
    if (session) {
      const { accessToken: _access, totpSecret: _secret, otpauthUrl: _url, ...persisted } = session;
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch { /* storage unavailable: session stays in memory only */ }
  emit();
}

export function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `web-${Date.now().toString(36)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return 'web-session';
  }
}

export function csrfToken(): string | null {
  const match = document.cookie.split(';').map(c => c.trim()).find(c => c.startsWith('mou_csrf='));
  return match ? decodeURIComponent(match.slice('mou_csrf='.length)) : null;
}
