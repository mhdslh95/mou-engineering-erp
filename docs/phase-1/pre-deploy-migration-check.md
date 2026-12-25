# Pre-deploy migration check (proposal)

Before deploying, run migrations against a throwaway copy of the
production schema (Render pre-deploy command or a CI job with a
scratch Postgres): apply every migration in order, boot the API
against it, and fail the deploy on any error. This catches constraint
and ordering problems like the numbering document-type check before
they reach production. Documentation only; no Render settings changed.
