# My account & security in the web app

Web-only slice over existing endpoints: change password
(`POST /auth/change-password`, current + new + confirm, clear wrong-current
message), TOTP enrolment (`POST /auth/totp/enroll` shows the secret and
otpauth link as text — no QR library and no external QR service — then
`POST /auth/totp/verify` with a 6-digit code and recovery codes shown
once; enabled state from the session), and active sessions
(`GET /auth/sessions`) with revoke via `DELETE /auth/sessions/:id` for
non-current sessions.

Excluded: disabling TOTP, account deactivation, QR rendering (needs a
dependency decision), and any API change.
