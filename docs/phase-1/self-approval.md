# Self-approval

`legal_entities.allow_self_approval` (migration 0031, default false).
When false, `decide()` keeps the exact current refusal: 409 "The
requester cannot approve their own request". When true, the requester
may approve their own request and a separate `workflow.self_approved`
audit event is written (amount, currency, sequence, selfApproved,
reason) in addition to the normal decision event. The setting is read
and changed via `GET/PATCH /legal-entities/:id/settings` under
`roles.manage`, audited as `legal_entity.self_approval_changed` with
old and new values. The web toggle lives in Users & access with a
warning. Enabling it for a company is an owner action from the UI;
nothing enables it automatically.
