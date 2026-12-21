# Initial Database Design — Phase 0

PostgreSQL is proposed as the central transactional database. This is a domain model for validation, not a migration or final schema.

## Modeling rules

- UUID primary keys for externally referenced aggregates; human-readable document numbers are separate, scoped, and gap-controlled where legally required.
- `created_at`, `updated_at`, `created_by`, `updated_by`, version/row-version, and lifecycle status on mutable business records.
- Soft archival for ordinary records; no hard deletion of approved financial, contractual, payroll, or audit records.
- Money stored as integer minor units or `numeric` with explicit currency; never floating point.
- Exchange rates carry source, effective date/time, base/quote currency, and approval context.
- Dates that represent business events are separated from system timestamps and carry time-zone context where relevant.
- Attachments live in object storage; PostgreSQL stores metadata, hashes, versions, permissions, retention, and links.
- Audit events are append-only and capture actor, device/session, operation, before/after references, reason, and correlation ID.
- Row-level authorization is enforced in the application/service layer and, where suitable, reinforced with database policies; project/site/entity scope is explicit.

## Core entity groups

### Organization and identity

- `legal_entities`, `branches`, `departments`, `positions`, `employees`
- `users`, `roles`, `permissions`, `role_permissions`, `user_role_assignments`
- `access_scopes` (entity/branch/project/site/module/operation), `financial_limits`
- `delegations`, `sessions`, `devices`, `audit_events`

### Parties and master data

- `parties`, `party_roles` (owner, consultant, subcontractor, supplier, client, authority)
- `party_contacts`, `party_bank_accounts` (restricted), `party_documents`
- `countries`, `currencies`, `exchange_rates`, `tax_rules`, `fiscal_periods`
- `units_of_measure`, `materials`, `material_categories`, `equipment_types`, `labor_trades`
- `cost_centers`, `chart_of_accounts`

### Tenders, projects, and BOQ

- `tender_opportunities`, `tender_documents`, `tender_boq_items`
- `estimate_components`, `supplier_quotations`, `pricing_scenarios`, `bid_submissions`
- `projects`, `project_participants`, `joint_ventures`, `sites`
- `buildings`, `zones`, `levels`, `project_templates`
- `boq_sections`, `boq_items`, `boq_item_revisions`, `budgets`, `budget_lines`

### Engineering, planning, and field execution

- `drawings`, `document_revisions`, `rfis`, `material_submittals`, `design_reviews`, `design_comments`, `technical_clashes`, `value_engineering_items`
- `wbs_nodes`, `activities`, `activity_dependencies`, `schedule_baselines`, `activity_progress`
- `daily_reports`, `daily_report_quantities`, `daily_report_labor`, `daily_report_equipment`, `daily_report_materials`
- `site_photos`, `obstacles`, `field_tasks`, `offline_operations`, `sync_conflicts`

### Finance, accounting, contracts, and claims

- `contracts`, `contract_parties`, `contract_milestones`, `contract_obligations`
- `payment_certificates`, `payment_certificate_lines`, `retentions`, `advances`
- `variations`, `claims`, `guarantees`, `insurance_policies`, `disputes`
- `commitments`, `cash_flow_forecasts`, `cost_actuals`, `cost_forecasts`
- `journal_entries`, `journal_lines`, `invoices`, `payments`, `receipts`, `tax_transactions`
- `accounting_period_closures`, `bank_reconciliations` (subject to finance design)

### Procurement, inventory, logistics, assets

- `purchase_requests`, `rfqs`, `quotation_comparisons`, `purchase_orders`, `goods_receipts`, `supplier_evaluations`
- `warehouses`, `stock_items`, `stock_movements`, `stock_counts`, `stock_batches`, `material_consumption_rates`
- `transport_requests`, `shipments`, `vehicles`, `drivers`, `proofs_of_delivery`, `fuel_logs`, `vehicle_maintenance`
- `assets`, `asset_allocations`, `equipment_hours`, `maintenance_plans`, `breakdowns`, `spare_parts`

### HR, quality, safety, documents, workflow

- `employee_assignments`, `attendance_records`, `shifts`, `leave_requests`, `payroll_periods`, `payroll_lines` (restricted)
- `inspection_plans`, `inspection_requests`, `material_tests`, `ncrs`, `capas`, `safety_incidents`, `risk_assessments`
- `documents`, `document_versions`, `document_links`, `correspondence`, `meeting_minutes`, `decisions`
- `workflow_definitions`, `workflow_instances`, `workflow_steps`, `tasks`, `approvals`, `notifications`

### Risk, handover, knowledge, performance, sustainability

- `risks`, `issues`, `permits`, `legal_matters`, `compliance_checks`
- `handover_packages`, `punch_items`, `commissioning_tests`, `warranty_cases`, `maintenance_requests`
- `knowledge_articles`, `lessons_learned`, `sops`, `specifications`
- `performance_reviews`, `kpi_definitions`, `kpi_snapshots`
- `sustainability_readings`, `waste_records`, `environmental_incidents`

### AI and analytics

- `ai_runs`, `ai_findings`, `ai_recommendations`, `ai_source_links`, `ai_feedback`
- `report_definitions`, `report_schedules`, `dashboard_layouts`
- Read models/materialized views for executive KPIs, refreshed under controlled jobs and reconciled to source data.

## Key relationships

- Legal entity → branches, projects, contracts, accounting periods, tax rules.
- Project → sites/buildings/zones/levels, BOQ, WBS/activities, contracts, budgets, documents, risks.
- BOQ item → estimate, budget, procurement, inventory consumption, field quantities, payment lines, cost actuals/forecasts.
- Activity → dependencies, resources, progress, documents, inspections, delay events, EVM snapshots.
- Contract → parties, milestones, payment certificates, variations, claims, guarantees, retentions, advances.
- Purchase order → commitments, receipts, stock movements, supplier invoices, journal entries.
- Document version → approvals, correspondence, and polymorphic links to project/site/BOQ/activity/contract.
- Workflow instance → subject record, steps, approvals, escalations, notifications, audit events.

## Integrity controls

- Foreign keys and uniqueness constraints for codes/document numbers within their legal scope.
- Check constraints for status transitions, non-negative quantities where applicable, currency consistency, and date ordering.
- Balanced journal enforcement before posting; posted entries corrected by reversal.
- Payment-certificate cumulative quantity/value cannot exceed approved contract + approved variations without an explicit authorized exception workflow.
- Stock movements are append-only; balances are derived/reconciled, with controlled adjustments.
- Schedule baselines and approved document revisions are immutable snapshots.
- Idempotency keys for offline operations, imports, webhooks, and payment-related submissions.

## Migration design requirements

- Source-to-target mapping for every table/field/status/attachment link.
- Stable legacy IDs preserved in mapping tables.
- Dry-run import into an isolated database, reconciliation of counts, totals, hashes, relationships, and samples.
- Exception queue for duplicates, orphans, missing attachments, invalid statuses, and currency/date ambiguity.
- Rollback by restoring the pre-migration snapshot and disabling cutover; legacy system remains untouched until acceptance.
