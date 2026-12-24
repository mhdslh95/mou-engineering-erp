# Activity log and global search in the web app

Web-only slice, no API change. Activity log card with entity-type, action,
actor, and date filters over `GET /audit-events`, previous/next paging
(limit/offset), CSV export of the same filters from
`audit-events/export.csv` with a truncation warning, and a clear message
without `audit.read`. Global search shows type/code/title/status, scrolls
to the matching section when one exists (projects, parties, documents,
tasks) and stays read-only otherwise, with empty and no-permission
(`master_data.read`) states.

Decision for Mo: whether the CSV export should download through an
authenticated fetch instead of a new tab (current approach relies on the
browser session).
