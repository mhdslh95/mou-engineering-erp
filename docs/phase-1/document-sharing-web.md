# Document sharing and temporary links in the web app (24 December 2026)

Status: implemented on its own branch with a pull request to `develop`,
awaiting Mo's review. Not merged, not deployed.

- Selected-document panel: shares list (grantee, type, access level, expiry,
  status) with create (actor/party per the existing API, view/download/edit,
  optional expiry) and revoke; temporary links list (created, expiry,
  remaining uses, status) with create (validity days, optional use limit)
  and revoke. The raw token is shown once after creation with a copy button
  and is not stored in the UI afterwards.
- Signed-in link redemption: paste a token and redeem, with distinct Arabic/
  English errors for revoked, expired, and exhausted links.
- API: link responses gained additive `remainingUses` and effective
  `expired`/`exhausted` status. No existing field or access rule changed;
  `documents.read`/`documents.write` still gate every route as before.
- No new dependency and no new public route.

## Deferred decision for Mo: anonymous link access

Not implemented in this slice: a public page where a link opens without an
account. Recommendation: keep redemption signed-in only for now. The current
model ties every redemption to an identified entity member, which keeps the
audit trail and revocation meaningful; an anonymous route would need its own
threat model (token leakage, enumeration, rate limiting, download vs view,
watermarking) and a decision on whether external parties may ever see
contract documents. If Mo wants external sharing, decide first: view-only or
download, maximum lifetime, and whether the recipient must prove an email.
