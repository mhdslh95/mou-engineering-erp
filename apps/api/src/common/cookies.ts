import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { ForbiddenException } from '@nestjs/common';
import { isProductionLike } from './actor';

// Refresh-token cookie + CSRF double-submit.
//
// Why double-submit: the only cookie-authenticated, state-changing endpoints
// are POST /auth/refresh and POST /auth/logout. A synchronizer token would
// need server-side token state per session for two endpoints; a signed
// double-submit cookie is stateless, and the HMAC signature (keyed by
// CSRF_SECRET) stops an attacker who can set cookies on a sibling subdomain
// from forging a matching pair. SameSite=Lax already blocks cross-site POST
// cookies in modern browsers; the CSRF check is the second layer, not the
// only one. Login/forgot/reset do not rely on any cookie and are exempt;
// every other endpoint is Bearer-authenticated, so CSRF does not apply.
export const REFRESH_COOKIE = 'mou_refresh';
export const CSRF_COOKIE = 'mou_csrf';
export const CSRF_HEADER = 'x-csrf-token';
const REFRESH_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // matches refresh lifetime
const DEV_CSRF_SECRET = 'change-me-local-only';

export function csrfSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.CSRF_SECRET;
  if (isProductionLike(env.NODE_ENV) && (!secret || secret === DEV_CSRF_SECRET))
    throw new Error('CSRF_SECRET must be set to a real secret outside development/test');
  return secret ?? DEV_CSRF_SECRET;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    cookies[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim());
  }
  return cookies;
}

function baseAttributes(env: NodeJS.ProcessEnv): string {
  return `SameSite=Lax${isProductionLike(env.NODE_ENV) ? '; Secure' : ''}`;
}

export function refreshCookieHeader(token: string, env: NodeJS.ProcessEnv = process.env): string {
  return `${REFRESH_COOKIE}=${encodeURIComponent(token)}; HttpOnly; ${baseAttributes(env)}; Path=/api/v1/auth; Max-Age=${REFRESH_MAX_AGE_SECONDS}`;
}
export function clearRefreshCookieHeader(env: NodeJS.ProcessEnv = process.env): string {
  return `${REFRESH_COOKIE}=; HttpOnly; ${baseAttributes(env)}; Path=/api/v1/auth; Max-Age=0`;
}

export function createCsrfToken(env: NodeJS.ProcessEnv = process.env): string {
  const value = randomBytes(32).toString('base64url');
  const signature = createHmac('sha256', csrfSecret(env)).update(value).digest('base64url');
  return `${value}.${signature}`;
}
export function csrfCookieHeader(token: string, env: NodeJS.ProcessEnv = process.env): string {
  // Not HttpOnly by design: the web app reads it and echoes it in the header.
  // Path=/ so the web app (served from /) can read it via document.cookie.
  return `${CSRF_COOKIE}=${encodeURIComponent(token)}; ${baseAttributes(env)}; Path=/; Max-Age=${REFRESH_MAX_AGE_SECONDS}`;
}
export function clearCsrfCookieHeader(env: NodeJS.ProcessEnv = process.env): string {
  return `${CSRF_COOKIE}=; ${baseAttributes(env)}; Path=/; Max-Age=0`;
}

export function verifyCsrf(cookieHeader: string | undefined, headerToken: string | undefined, env: NodeJS.ProcessEnv = process.env): void {
  const cookieToken = parseCookies(cookieHeader)[CSRF_COOKIE];
  const fail = () => { throw new ForbiddenException('CSRF validation failed'); };
  if (!cookieToken || !headerToken || cookieToken !== headerToken) fail();
  const [value, signature] = cookieToken.split('.');
  if (!value || !signature) fail();
  const expected = createHmac('sha256', csrfSecret(env)).update(value).digest('base64url');
  const a = Buffer.from(signature), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) fail();
}
