# Purchase orders from approved requests

`purchase-orders` module (migration `0026_purchase_orders`, additive only):
create from an **approved** purchase request only (409 otherwise, 404 when
the request is not in the entity), one active (draft/issued) order per
request (409 on duplicate), list/get, `issue` (draft→issued) and `cancel`
(draft/issued→cancelled) with 409 on any other transition. The order number
comes from numbering rules of type `purchase_order`; with no rule it stays
null, exactly like purchase requests. Totals above the user's authority
limit are rejected 403 through the existing authority engine
(`purchase.request` operation); its rules are unchanged. Every create,
issue, and cancel writes an audit event.

Permission: this slice reuses `purchase.request`. Open question for Mo:
should purchase orders get their own `purchase.order` permission key?
