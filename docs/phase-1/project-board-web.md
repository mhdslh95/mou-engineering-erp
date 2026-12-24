# Project board, phases, and participants in the web app (24 December 2026)

Status: implemented on its own branch with a pull request to `develop`,
awaiting Mo's review. Not merged, not deployed.

- Selected-project board from `GET /projects/:id/dashboard`: sites,
  documents, phases by status, open/total tasks, active participants —
  only indicators the endpoint actually returns.
- Phases: list (sequence, name, status, planned/actual dates), create, and
  status change. A server 409 on an invalid transition shows the allowed
  transitions in Arabic and English (D-14 unchanged).
- Participants: list (party, role, period, status with «منتهي» as the server
  reports it), add, and end participation (D-13 unchanged).
- No API change was needed; no new dependency.
