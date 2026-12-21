# Database

PostgreSQL migrations live in `database/migrations`. The first migration creates legal entities, branches, projects, sites, offline operations, sync conflicts, and audit events. Apply locally with `npm run db:migrate`; seed synthetic demo data with `npm run db:seed`.

Migration `0002_review_hardening.sql` adds legal-entity scoping, required indexes/unique conflict operation, and `updated_at` triggers.

Migration `0003_organization_and_idempotency_scope.sql` scopes idempotency uniqueness by legal entity and adds organization status/version/departments. Check duplicate `sync_conflicts.operation_id` rows before applying unique indexes to legacy data.
