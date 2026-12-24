# Payment recording on purchase orders

Internal recording only — no payment provider, gateway, or real money
movement. `payments` module (additive migration `0027_payments`): record a
payment against an **issued** purchase order only (404/409 otherwise),
amount must be positive and within the remaining balance (409 naming the
remaining amount), list/get, and void with a mandatory reason (409 when
already void). Numbering type `payment`, null without a rule. Authority
limit enforced through the existing engine. Permissions:
`finance.request` to record/read, `finance.approve` to void. Audit events
on record and void.

Decision for Mo: whether partial payments in a currency different from the
order currency should be allowed (currently recorded as given, remaining
balance computed in the order's amounts).
