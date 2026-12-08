# WebIntentOS

**Intent-driven financial operations platform**

[Live application](https://web-intent-os-pearl.vercel.app/) · [API service](https://webintentos-1-9cyt.onrender.com) · [GitHub repository](https://github.com/Siddaji/WebIntentOS)

WebIntentOS converts natural-language financial investigation requests into structured, permission-checked, auditable workflows. It is a hackathon demonstration built around synthetic transaction data, not a connection to real banking systems.

## What it does

- Interprets supported investigation requests with the Gemini API.
- Validates the interpretation and creates deterministic workflow plans.
- Shows the plan for review and requires explicit user approval and confirmation before execution.
- Enforces `ADMIN`, `ANALYST`, and `VIEWER` access rules.
- Investigates transactions and analyzes failed transactions and gateway failure rates.
- Generates saved transaction reports and aggregate CSV exports.
- Persists workflow execution history, step results, and audit events.
- Presents transaction statistics and recent activity on the dashboard.

## Application pages

- **Overview** — transaction totals, payment outcomes, gateway failure rates, and recent transactions.
- **Transactions** — searchable, filterable transaction records and transaction details.
- **Intent Workspace** — interpret a supported instruction, review the workflow plan, and approve or confirm execution.
- **Reports** and **Report Details** — generate aggregate reports, review saved results, and export CSV.
- **Execution History** and **Execution Details** — inspect owned workflow records, statuses, steps, and results.
- **Settings** — review account, role, and current session information.

## Architecture

- **Frontend:** React, TypeScript, Vite, and React Router.
- **Backend:** Node.js, Express, and TypeScript.
- **Database:** PostgreSQL accessed through Prisma ORM.
- **Intent interpretation:** Google Gemini Developer API, used on the backend.
- **Authentication and authorization:** JWT bearer tokens, bcrypt password hashes, and server-side role checks.
- **Validation:** Zod schemas for request data and Gemini intent output.

## Security and execution boundaries

Gemini interprets a request; it does not produce executable code or access the database. The backend validates the interpretation, then constructs a deterministic plan using a fixed action registry. Only registered actions can execute.

Users review the plan and explicitly approve and confirm execution in the Intent Workspace. The backend also enforces authentication, role permissions, workflow ownership, and workflow state. Investigation actions read transaction data and do not modify financial records. WebIntentOS has no real banking integration and cannot transfer money, issue refunds, or mutate transactions. Workflow, step, report, and audit records are persisted as application records.

Reports contain aggregate counts and filters rather than individual transaction details. Report access and workflow history are scoped to the authenticated user. Audit records capture workflow and report operations.

## Database and migrations

The Prisma schema defines:

- `User` and the `UserRole` enum (`ADMIN`, `ANALYST`, `VIEWER`).
- `Transaction` for synthetic payment records.
- `WorkflowExecution` and `WorkflowStep` for planned and executed investigations.
- `AuditLog` for persisted application events.
- `Report` for saved report metadata and an optional JSONB aggregate snapshot.

Checked-in migrations:

1. `20261204213000_initial_schema` — creates the initial schema, tables, indexes, and relations.
2. `20261208130000_add_report_snapshot` — adds the nullable `Report.snapshot` JSONB column.

From the repository root, `npm --prefix server run db:deploy` applies pending checked-in migrations; it does not reset or seed the database.

## Synthetic dataset

The deterministic transaction seed creates **420 synthetic records**:

- **287 SUCCESS**
- **76 FAILED**
- **57 PENDING**

Records use synthetic references, payment gateways, currencies, amounts, dates, and failure reasons. They do not represent real customers or payments.

## Screenshots

These are existing repository screenshots; no screenshots have been fabricated.

<p><img src="docs/screenshots/task06-dashboard-desktop.png" alt="WebIntentOS transaction dashboard" width="800"></p>

<p><img src="docs/screenshots/task06-transactions-mobile.png" alt="Transaction records and filters on a mobile viewport" width="400"></p>

<p><img src="docs/screenshots/task07-intent-desktop.png" alt="Structured interpretation and workflow preview" width="800"></p>

<p><img src="docs/screenshots/task08-workflow-desktop.png" alt="Deterministic workflow plan" width="800"></p>

Additional existing mobile screenshots are available in [`docs/screenshots/`](docs/screenshots/).

## Local development

### Requirements

- Node.js `22.23.2` (the version in `.node-version`)
- npm
- PostgreSQL

### Install and configure

From the repository root:

```bash
npm --prefix client ci
npm --prefix server ci
```

Copy `client/.env.example` to `client/.env` and `server/.env.example` to `server/.env`. Replace the server placeholders with local PostgreSQL connection URLs and a local JWT secret. Do not commit `.env` files.

Generate and validate the Prisma client, then apply the checked-in migrations to the configured database:

```bash
npm --prefix server run db:generate
npm --prefix server run db:validate
npm --prefix server run db:deploy
```

Start the applications in separate terminals from the repository root:

```bash
npm run dev:server
npm run dev:client
```

The Vite client runs at `http://localhost:5173`; the API defaults to `http://localhost:3000`. The client uses `VITE_API_URL` as its API base. The shared API configuration adds `/api` when it is absent and avoids duplicating the prefix when it is already present.

### Optional local seed

The user seed requires a local-only `DEMO_USER_PASSWORD` and applies it to the seeded demo accounts; the transaction seed creates the 420 synthetic records. Do not run these seed commands in production.

```powershell
$env:DEMO_USER_PASSWORD = "<local-only password value>"
npm --prefix server run db:seed
Remove-Item Env:DEMO_USER_PASSWORD
npm --prefix server run db:seed:transactions
```

The optional one-time production account provisioner is separate from application startup and deployment. It updates three existing role accounts and requires `NODE_ENV=production` plus `PROVISION_ADMIN_EMAIL`, `PROVISION_ADMIN_PASSWORD`, `PROVISION_ANALYST_EMAIL`, `PROVISION_ANALYST_PASSWORD`, `PROVISION_VIEWER_EMAIL`, and `PROVISION_VIEWER_PASSWORD`. Run it only from a secure environment with database access; never commit or persist the credentials.

## Environment configuration

The server validates its environment in `server/src/config/env.ts`. Values below are descriptions or placeholders, not credentials.

- `VITE_API_URL` — **required at client build time**; local example: `http://localhost:3000/api`. In production, use the backend origin or its `/api` base.
- `DATABASE_URL` — **required**; placeholder: `<Neon pooled PostgreSQL connection URL with TLS>`.
- `DIRECT_URL` — **required**; placeholder: `<Neon direct PostgreSQL connection URL with TLS>`.
- `JWT_SECRET` — **required**; placeholder: `<random secret of at least 32 characters>`.
- `CLIENT_ORIGIN` — optional; defaults to `http://localhost:5173`. In production set it to the exact Vercel origin.
- `PORT` — optional; defaults to `3000`. Render supplies this in production.
- `NODE_ENV` — optional; defaults to `development`; use `production` on Render.
- `JWT_EXPIRES_IN` — optional; defaults to `900` seconds.
- `GEMINI_API_KEY` — optional for server startup, required for Gemini intent interpretation; placeholder: `<server-side Gemini API key>`.
- `GEMINI_MODEL` — optional; defaults to `gemini-3.5-flash-lite`.

Keep database URLs, `JWT_SECRET`, and `GEMINI_API_KEY` on the backend. Do not put secrets in `VITE_*` variables or the browser bundle.

## Production deployment

### Frontend — Vercel

The live frontend is [web-intent-os-pearl.vercel.app](https://web-intent-os-pearl.vercel.app/). Set the build-time `VITE_API_URL` in the Vercel project to the backend origin, `https://webintentos-1-9cyt.onrender.com`. The frontend API configuration adds the `/api` prefix centrally, so API requests use `/api/v1/...`.

### Backend — Render

The live API is [webintentos-1-9cyt.onrender.com](https://webintentos-1-9cyt.onrender.com). It is a manually configured Render Free web service in Oregon, not a paid Blueprint deployment. The checked-in `render.yaml` describes a different paid Starter Blueprint and is not the configuration for this live service.

For the manually configured backend service, use the `server` directory as the root and these build/start commands:

```text
Build: npm ci --include=dev && npm run db:generate && npm run build
Start: npm start
```

The server listens on `0.0.0.0` and uses Render's `PORT`. Configure `NODE_ENV=production`, `CLIENT_ORIGIN=https://web-intent-os-pearl.vercel.app`, the two Neon connection variables, a strong `JWT_SECRET`, and the Gemini key/model in Render's environment settings. The production CORS policy permits the exact `CLIENT_ORIGIN`; it does not use a wildcard.

Render Free does not provide Render Shell access. To apply a new migration, run `npm --prefix server run db:deploy` from an authorized, secure environment with the production `DATABASE_URL` and `DIRECT_URL` supplied privately. Apply migrations before deploying code that depends on them. Do not run development migrations or seed commands against production.

### Database and health checks

The production database is Neon PostgreSQL. Use its pooled connection for `DATABASE_URL` and direct connection for `DIRECT_URL`; require TLS. Keep both values private.

- `GET /api/v1/health` — API liveness.
- `GET /api/v1/health/ready` — readiness check including a database query. This is the Render health-check path.

## API overview

All API routes use the `/api/v1` prefix. Health checks and login are public; other endpoints require a valid JWT unless noted. Request validation is performed by Zod.

- `POST /api/v1/auth/login` — authenticate and receive a JWT.
- `GET /api/v1/auth/me` — return the authenticated account.
- `GET /api/v1/dashboard/summary` — transaction totals and gateway statistics.
- `GET /api/v1/transactions` and `GET /api/v1/transactions/:id` — list/filter and inspect transactions.
- `POST /api/v1/intents/interpret` — interpret a supported instruction; ADMIN and ANALYST.
- `GET /api/v1/workflows` and `GET /api/v1/workflows/:workflowId` — list and inspect the caller's workflow history.
- `POST /api/v1/workflows/plan` — validate and save a deterministic plan; ADMIN and ANALYST.
- `POST /api/v1/workflows/:workflowId/execute` — execute an owned planned workflow after UI confirmation; ADMIN and ANALYST.
- `GET /api/v1/reports` and `GET /api/v1/reports/:reportId` — list and inspect the caller's reports.
- `POST /api/v1/reports` — generate an aggregate report; ADMIN and ANALYST.
- `GET /api/v1/reports/:reportId/export.csv` — export the caller's saved aggregate report.

The development-only role-check routes under `/api/v1/auth/test` are not mounted in production. Audit events are persisted internally; there is no public audit-list endpoint.

## Limitations

WebIntentOS is a hackathon demonstration for investigating synthetic financial records. It does not connect to banks, payment processors, or real transaction systems. Its workflows are limited to registered read-only investigation actions; they do not transfer money, issue refunds, or change transaction records. Gemini interpretation is limited to the supported intent types, and unsupported instructions are rejected.
