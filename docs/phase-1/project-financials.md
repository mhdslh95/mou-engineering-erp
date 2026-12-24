# Project financial summary

Read-only aggregation, no new table: `GET /projects/:id/financials` with
`legalEntityId` and optional `currency`. Per currency (never summed across
currencies): approved purchase requests, issued purchase orders, recorded
payments (void excluded, cancelled orders excluded), and remaining on
issued orders. All amounts are SQL aggregates from the database.

Permission: `projects.read` to call; financial figures only for users with
`finance.request` or `finance.approve` in the entity — otherwise
`restricted: true` with no figures instead of an error. Missing or
cross-entity project is a clear 404. The web board shows the cards per
currency, a clear restricted message, and an empty state.

Decision for Mo: whether restricted users should see counts without amounts.
