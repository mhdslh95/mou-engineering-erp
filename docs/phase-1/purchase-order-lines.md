# Purchase order lines

Migration 0030 adds `purchase_order_lines` (additive only). Creating an
order with `lines` computes `total` server-side from line totals; the
client total is ignored then. `GET /purchase-orders/:id` returns lines
ordered by `line_no`. `PATCH /purchase-orders/:id/lines` replaces all
lines on a draft order only (409 otherwise) and recomputes the total.
Permission stays `purchase.request`. The web form has a line editor with
a live total, and the print sheet shows the lines table when lines
exist. Currency is the order's single currency for all lines.
