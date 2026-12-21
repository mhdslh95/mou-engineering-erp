# Database

PostgreSQL migrations live in `database/migrations`. The first migration creates legal entities, branches, projects, sites, offline operations, sync conflicts, and audit events. Apply locally with `npm run db:migrate`; seed synthetic demo data with `npm run db:seed`.
