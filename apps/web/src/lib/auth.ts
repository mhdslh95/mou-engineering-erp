// Session handling for the web app.
//
// Storage decision (see docs/phase-1/web-login.md): the access token lives in
// memory only. The refresh token, session id, scope and user summary live in
// sessionStorage so a page reload can restore the session, and they are
// cleared when the tab closes or on logout. Trade-off, stated plainly:
// sessionStorage is readable by any script running on this origin, so an XSS
// flaw could exfiltrate the refresh token; the safer end state is an
// HttpOnly refresh cookie issued by the API, which needs an API change and
// CSRF protection and is recorded as an open decision for Mo. localStorage
// was rejected because it would keep the refresh token across browser
// restarts on shared machines.
export interface SessionUser { id: string; legalEntityId: string; actorId: string; email: string; totpEnabled: boolean; }
export interface Session {
  sessionId: string;
  scope: 'full' | 'totp_enrolment';
  accessToken: string;
  refreshToken: string;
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

export function persistedRefreshToken(): string | null {
  if (current) return current.refreshToken;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    return typeof parsed.refreshToken === 'string' ? parsed.refreshToken : null;
  } catch { return null; }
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
