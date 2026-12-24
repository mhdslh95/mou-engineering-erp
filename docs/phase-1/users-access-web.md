# Users & access in the web app

Additive `GET /auth/users` (`roles.manage`, `legalEntityId`) returning id,
email, actorId, totpEnabled, status, createdAt — never a password hash or
TOTP secret. The web card lists login accounts, creates one with the
password policy shown before submit, assigns a role to an account, and
lists/archives role assignments. Without `roles.manage` the card shows a
clear Arabic/English message instead of errors.

Decision for Mo: whether account deactivation/reactivation should be
exposed here (no endpoint exists yet; status is display-only).
