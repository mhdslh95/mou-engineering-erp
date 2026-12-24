# TOTP_ADMIN_ENFORCEMENT environment switch

Admins (`roles.manage`) without TOTP enabled are normally forced into
TOTP enrolment at login. `TOTP_ADMIN_ENFORCEMENT` controls that:

- `on` (default when unset; any value other than `off`): current behavior.
- `off`: an admin with `totp_enabled=false` signs in with a full session,
  no enrolment request, no secret issued. The waiver is audited as
  `user.login_totp_waived` with actor and legal entity.

Users who already have TOTP enabled always still need their code — `off`
never bypasses an enabled second factor, and no user data changes.

**Warning:** `off` reduces security (admin accounts run on password
alone). It is for temporary use only; return it to `on` as soon as the
reason for disabling it passes.
