# Account sessions

`GET /auth/sessions` keeps its contract of returning every session
(including revoked ones, marked by `revokedAt`) and now also returns
`scope` and `current` marking the session the request
came from. `POST /auth/sessions/revoke-others` revokes every other
session, returns the count, and audits `user.sessions_revoked_others`.
The web card filters revoked sessions out, shows scope and a Current badge, hides revoke on the current
session, and offers revoke-all-others behind a confirmation with the
revoked count in the notice. No migration was needed: `scope` and
`revoked_at` already existed.
