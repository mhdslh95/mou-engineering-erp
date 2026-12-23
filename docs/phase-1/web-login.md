# Web sign-in slice (23 December 2026)

Status: implemented on its own branch with a pull request to `develop`, awaiting
Mo's review. Not merged, not deployed.

## What changed

- API: the registered identity (Bearer access token) is now the primary path
  for every protected route, with or without `@RequirePermission`.
  `x-actor-id` remains a development-only assertion and stays rejected
  outside development. Public routes are only `/health`, `/auth/login`,
  `/auth/refresh`, `/auth/forgot-password` and `/auth/reset-password`.
  An invalid, expired or revoked Bearer token answers 401 (so the web app can
  refresh once and retry); a valid identity without the permission answers
  403. A `totp_enrolment` session is confined to TOTP enrol/verify and
  session list/revoke.
- Web: a real sign-in screen against `POST /auth/login` (email + password,
  optional TOTP code), no data UI before sign-in, one automatic refresh on
  401 with a single retry, logout revoking the server session
  (`DELETE /auth/sessions/:id`), and a TOTP enrolment screen (secret +
  `otpauth://` setup link, code verification, recovery codes shown once)
  when the session scope is `totp_enrolment`. Rendering the enrolment secret
  as a QR image was not added: it needs a new dependency (and lockfile
  change), which is left as a decision below rather than smuggled in.

## Decisions for Mo (with recommendation)

1. **How does the web app know `legalEntityId` at sign-in?**
   Implemented: deployment configuration `VITE_LEGAL_ENTITY_ID`; when unset,
   the login screen asks for the entity id. No pre-authentication entity list
   endpoint was created, because it would leak the company's structure to
   anyone who can reach the API. Recommendation: keep configuration for the
   single-company deployment, and only revisit if one deployment must serve
   several entities — then resolve the entity server-side from the email
   domain or an invite, still without a public list. Question for Mo:
   confirm configuration, or require the manual field always?
2. **Where do tokens live in the browser?**
   Implemented, as the safest option without an API change: access token in
   memory only; refresh token + session id + scope + user summary in
   `sessionStorage` (cleared on tab close and logout), rotated on every
   refresh. Trade-off, stated plainly: `sessionStorage` is readable by any
   script on the origin, so an XSS flaw could exfiltrate the refresh token.
   `localStorage` was rejected (survives browser restarts on shared
   machines). Recommendation: move the refresh token to an HttpOnly,
   SameSite cookie issued by the API, with CSRF protection, as the next
   hardening slice. Question for Mo: approve that API change, or accept the
   sessionStorage trade-off for now?
3. **QR image for TOTP enrolment:** approve adding a QR rendering dependency,
   or is secret + setup link enough?

## Token hardening (23 December 2026)

The refresh token is now an HttpOnly cookie (`mou_refresh`, SameSite=Lax,
Secure in production-like environments, Path=/api/v1/auth, 30 days), set by
login/refresh with rotation and old-token revocation, cleared by the new
`POST /auth/logout` which also revokes the server session. No response body
contains a refresh token, and no refresh token is stored in browser storage.
CSRF protection is a signed double-submit cookie (`mou_csrf` + `x-csrf-token`
header, HMAC keyed by `CSRF_SECRET`, required outside development/test),
checked on the only cookie-authenticated state-changing endpoints
(refresh/logout) with a 403 on failure. CORS allows credentials from
`WEB_ORIGIN` only.

Breaking change for other API clients: `POST /auth/refresh` no longer accepts
a refresh token in the request body, and login/refresh responses no longer
return one. A non-browser client (runner/script) would need a cookie jar plus
the CSRF header, or a separate service-token mechanism — that is a decision
for Mo, not implemented here.
