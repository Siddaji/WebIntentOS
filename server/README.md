# Backend local development

## Authentication configuration

Copy `.env.example` to `.env` if needed. Set `JWT_SECRET` to a locally generated random value of at least 32 characters. `JWT_EXPIRES_IN` is the token lifetime in seconds and defaults to 900 seconds (15 minutes). Never use the example placeholder in a deployed environment.

## Local demo accounts

The seed can create these local-only accounts:

- `admin@webintentos.dev` — ADMIN
- `analyst@webintentos.dev` — ANALYST
- `viewer@webintentos.dev` — VIEWER

Set `DEMO_USER_PASSWORD` to a strong, local-only password before seeding. The seed stores a bcrypt hash, uses the same supplied password for all three accounts, does not update existing matching users, and is not part of application startup. Never run this seed or reuse a development seed password in production.

For existing production demo accounts, use the manual one-time procedure in the root README. It is separate from both seed commands and is never run automatically.

From the project root in PowerShell:

```powershell
$env:DEMO_USER_PASSWORD = "<local-only password>"
npm --prefix server run db:seed
Remove-Item Env:DEMO_USER_PASSWORD
```

## Workflow plan preview

`POST /api/v1/workflows/plan` is available to authenticated ADMIN and ANALYST users. It validates the Gemini-produced intent, then creates a deterministic plan from the approved action registry. Unsupported or clarification-required instructions return HTTP 422.

Plans are saved as `PLANNED` workflow executions with ordered steps and an audit event. Planning does not query transactions or execute actions. Client-supplied workflow steps are rejected.

## Workflow execution

`POST /api/v1/workflows/:workflowId/execute` requires an authenticated ADMIN or ANALYST who owns the planned workflow. It accepts an empty JSON object; the server reloads and validates the stored plan and executes only registered actions. It rejects malformed IDs, non-owned workflows, invalid plans, and workflows that are no longer `PLANNED`.

Execution reads only the selected transaction fields from PostgreSQL. Date ranges use UTC boundaries; gateway failure rates use all transactions for that gateway in the selected range as their denominator. Workflow and step state transitions and audit events are persisted, while transaction records are never modified. The Intent Workspace requires an explicit approval click and a separate confirmation before submitting execution.

## Execution history

Authenticated users can list and inspect only their own workflow records:

- `GET /api/v1/workflows?page=1&pageSize=10&status=COMPLETED`
- `GET /api/v1/workflows/:workflowId`

The list supports `PLANNED`, `RUNNING`, `COMPLETED`, and `FAILED` status filters. `RUNNING` maps to the persisted `EXECUTING` state. History responses include validated intent data, timestamps, step counts, persisted step outputs, and safe step errors. ADMIN does not bypass workflow ownership.

## Transaction reports

- `GET /api/v1/reports?page=1&pageSize=10` lists the authenticated user's reports.
- `POST /api/v1/reports` generates a report and is restricted to ADMIN and ANALYST.
- `GET /api/v1/reports/:reportId` returns a saved report owned by the caller.
- `GET /api/v1/reports/:reportId/export.csv` exports its saved aggregate snapshot.

The request accepts an optional title and filters (`from`, `to`, `status`, and `gateway`). Date filters are calendar dates interpreted in UTC. Report generation groups actual transaction rows in PostgreSQL and persists only filters and aggregate counts; it does not persist or export individual transaction details. Report creation and export are recorded in the audit log. Viewer accounts may inspect and export their own reports but cannot generate reports.

The `Report.snapshot` JSONB column is nullable so existing report records remain valid. New reports save the aggregate snapshot needed for durable detail views and CSV export. Apply schema changes with `npm run db:deploy`; this command does not seed or reset data.

Start the backend from the project root with:

```powershell
npm --prefix server run dev
```

Development-only role checks are available under `/api/v1/auth/test`. They are not mounted when `NODE_ENV=production`.

## Security configuration

Set `CLIENT_ORIGIN` to the deployed frontend origin. In production, only that exact origin is allowed. Keep `JWT_SECRET`, `DATABASE_URL`, `DIRECT_URL`, and `GEMINI_API_KEY` server-side. API request bodies are limited to 64 KB, and sensitive provider or database details are not returned to clients.
