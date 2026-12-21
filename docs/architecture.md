# Architecture Baseline — Phase 0 Proposal

This approved greenfield architecture is derived solely from the owner-approved master prompt and independence decision. The stack is fixed: React + TypeScript strict, Tailwind + shadcn/ui + Lucide, Node + NestJS, PostgreSQL, and Modular Monolith. Offline foundation (operation IDs, idempotency, conflict management) is Phase 1; full field operation is Phase 2. This is not authorization to build or deploy. The detailed Phase 0 package is in `docs/greenfield-foundation/`.

## Principles

- One company, multiple branches, legal entities, projects, sites, countries, currencies, and joint ventures; not multi-tenant SaaS.
- Modular monolith first: independently bounded modules, one deployable backend, shared transactions where integrity requires them.
- Central master data: parties, projects/sites, BOQ, materials, equipment, labor, contracts, documents, identity/permissions, workflow, notifications, and analytics.
- Every operational record carries the applicable legal entity, branch, project, site/building/zone, BOQ/activity, cost center, currency, and audit context.
- Arabic RTL and English LTR are first-class; dates, numbers, documents, and reports are locale-aware.
- Offline field work is supported, but sensitive financial/contractual operations become final only after server confirmation.
- AI is an assistive monitor/analyst/advisor layer with sources, confidence/limits, audit logs, cost controls, and human approval.

## Proposed stack

| Layer | Baseline | Validation required |
|---|---|---|
| Web | React, TypeScript strict, Tailwind CSS, shadcn/ui, Lucide | Table/Gantt/report performance, RTL quality, accessibility, offline/PWA behavior |
| API | Node.js, NestJS modular monolith, REST `/api/v1`, OpenAPI | Module boundaries, transaction patterns, background jobs, file processing |
| Database | PostgreSQL | Hosting choice, backup/restore, point-in-time recovery, latency, cost; evaluate Neon |
| Files | S3-compatible object storage | Versioning, signed URLs, malware scanning, retention, regional/data-residency needs |
| Identity | Application accounts, RBAC/ABAC, optional 2FA, session/device management | SSO/OTP needs, external-party isolation, payroll confidentiality |
| Offline | Local database + operation queue + conflict inbox | Device fleet, attachment sizes, conflict policy, sync observability |
| Jobs/integrations | Queue/workers, webhooks, import/export services | Email, e-invoicing, banking/government, P6/MS Project, BIM/DWG later |
| AI | Provider abstraction + local rules; optional Python document/analytics services | Data egress, Arabic quality, source grounding, evaluation, unit cost |
| Hosting | Evaluate Render and alternatives | Region, scaling, database/storage pairing, staging parity, rollback, support, total cost |

## Module map

### Foundation

1. Company, branches, legal entities, organization, delegations, joint ventures.
2. Identity, roles, project/site/module/operation permissions, financial limits.
3. Master data, parties, currencies/exchange rates, countries/tax configuration.
4. Documents/correspondence, workflow/tasks/approvals, notifications, audit.
5. Custom fields/forms/reports and automation rules with safety guardrails.

### Commercial and engineering

6. Tenders, estimating, pricing scenarios, bid conversion to project.
7. Projects/sites/buildings/zones/levels and BOQ.
8. Project lifecycle stages that may overlap.
9. Technical office: drawings, revisions, RFI, submittals, design review/comments, clashes, VE.
10. Planning: WBS, activities/dependencies, CPM, Gantt, baselines, delay analysis, EVM.
11. Field execution: daily reports, quantities, labor/equipment/material use, photos, obstacles, offline sync.
12. Quality/HSE: ITP, inspections, tests, NCR/CAPA, incidents, corrective actions.

### Financial and contractual

13. Engineering finance and cost control: budgets, commitments, actual/forecast cost, cash flow, variations.
14. Owner/subcontractor payment certificates.
15. Integrated accounting: chart of accounts, cost centers, journals, ledger, trial balance, tax/withholding/retention, e-invoicing by country, closing.
16. Contracts, claims, guarantees, insurance, advances, retentions, disputes, alerts.

### Supply and resources

17. Procurement/RFQ/quotation comparison/purchase orders/supplier evaluation.
18. Inventory: central/site stores, movements, stock counts, waste/returns, batches, reorder points, consumption variance.
19. Logistics/fleet: shipments, vehicles/drivers, proof of delivery, fuel, maintenance, licenses, incidents, cost.
20. Equipment/assets: ownership/rental, allocation, hours, maintenance, breakdowns, productivity, utilization.
21. HR/labor: files, allocation, attendance, shifts/overtime, payroll inputs, leave, training, productivity, restricted payroll permissions.

### Control and closure

22. Reports/KPIs with drill-down to project/site/activity/document and PDF/Excel export.
23. Risk, audit, compliance, permits, legal matters, decisions/changes.
24. Handover: punch lists, commissioning, as-built, O&M manuals, warranties, defect liability, maintenance, closure.
25. Executive command center and project/site map.
26. External portals for owner, consultant, subcontractors, and suppliers with strict data isolation.
27. Knowledge management, lessons learned, SOPs, specifications/codes, bilingual search.
28. GIS/maps and future BIM/DWG/drone/IoT/mobile integrations.
29. Organizational performance for projects, managers, teams, contractors, suppliers, labor, and equipment.
30. Sustainability: water/energy, waste, environmental requirements/incidents.

## Cross-module flows

- Winning tender → project, budget, BOQ, procurement plan, baseline schedule, contracts.
- BOQ/activity → planning, field quantities, cost, payment certificates, procurement, inventory consumption, EVM, reports.
- Purchase request → budget/commitment check → RFQ → purchase order → receipt/inspection → inventory → supplier invoice → accounting/payment.
- Daily site report → progress, labor/equipment/material actuals → schedule update, cost actuals, quality/safety events, management alerts.
- Document/submittal/RFI → workflow approval → linked activity/BOQ/site → correspondence and audit trail.
- Variation/claim → contract, budget, schedule, cash-flow, accounting, and approval impacts before finalization.
- Inspection/NCR → corrective action, re-inspection, handover punch list, performance analytics.

## Security baseline

- TLS, secure password hashing, session/device controls, optional 2FA, rate limiting, and suspicious-login monitoring.
- Server-side authorization on every operation; UI hiding is never the control.
- Segregation of creator/approver for sensitive operations and configurable financial limits.
- Immutable audit log for ordinary users; approved financial/contractual records are corrected by reversal/documented adjustment, not deletion.
- Input validation, parameterized queries, XSS/CSRF controls, secure file handling, signed expiring download URLs, and secrets management.
- External-party and payroll data isolation; least-privilege service accounts.
- Backup, restore drills, disaster-recovery objectives, retention/archive policy, and incident response.

## Offline and sync baseline

- Cache only the data a user/device is authorized and assigned to use.
- Queue create/update operations with client operation IDs and idempotency keys.
- Upload attachments resumably where feasible; show per-record sync state.
- Detect version conflicts and route them to a resolution inbox; never silently overwrite.
- Keep financial/contractual finalization server-confirmed.
- Log sync attempts, failures, retries, and resolutions for review.
