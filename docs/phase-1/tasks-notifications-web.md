# Tasks and notifications in the web app

A standalone «المهام / Tasks» section (`section-tasks`) sits before approvals:
my-tasks and all-tasks tabs, status/priority/project filters, overdue tasks
highlighted with colour and an explicit «متأخرة / Overdue» label, status
change buttons for every other status sent through `PATCH /tasks/:id` with
`expectedVersion` (server rejections are shown verbatim in Arabic/English —
no transition rules are invented in the UI), and per-task comments with
add-comment. Task creation gains due date and project/site selects from
already-loaded data, defaulting to `todo`.

A standalone notifications card (`section-notifications`) has unread/all
filtering through `unreadOnly`, mark-read on open, and mark-all-read. The
home dashboard unread card now scrolls to `section-notifications`.

Decision for Mo: whether mark-all-read should become a single API endpoint
instead of one request per notification.
