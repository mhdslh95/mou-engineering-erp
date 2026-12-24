# Document policy in the web app

Card beside documents showing the selected entity's policy exactly as the
server returns it (max size in MB, allowed mime types, retention days or
"not set"), an empty state when no policy exists with a create form, and
editing through `PUT /document-policies` with a clear Arabic/English
server-rejection message. Upload rejections now name the document policy
as the cause. No default values are invented in the UI; retention periods
are whatever the user enters.

Decision for Mo: the actual retention period and size/type limits per
entity — the interface only displays and edits them.
