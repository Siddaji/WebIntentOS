# WebIntentOS

An intent-driven financial operations workspace for the SpectoV National Hackathon 2026, Web Development track (SNH-WD-05).

WebIntentOS helps operations teams investigate payment transactions. It interprets supported instructions, builds deterministic plans, and—after explicit approval—runs read-only transaction queries while recording workflow and audit status.

## Architecture

- Frontend: React, TypeScript, Vite
- Backend: Node.js, Express, TypeScript
- Database: PostgreSQL through Prisma
- Authentication: JWT bearer tokens with bcrypt demo-account hashes
- Authorization: ADMIN, ANALYST, and VIEWER roles
- AI: Google Gemini interprets natural-language instructions only
- Workflow engine: Zod validates intent; a deterministic backend planner and registry construct and execute approved read-only actions

## Requirements

- Node.js 20.19 or newer
- npm

## Install

Install each application independently:

```bash
npm --prefix client install
npm --prefix server install
```

Copy `client/.env.example` to `client/.env` and `server/.env.example` to `server/.env` to customize local settings.

## Environment variables

### Client

- `VITE_API_URL` — API base URL, for example `http://localhost:3000/api`.

### Server

- `PORT` — API port; defaults to `3000`.
- `DATABASE_URL` — Prisma PostgreSQL pool connection URL.
- `DIRECT_URL` — Prisma direct PostgreSQL connection URL.
- `CLIENT_ORIGIN` — exact allowed browser origin.
- `NODE_ENV` — `development`, `test`, or `production`.
- `JWT_SECRET` — random secret of at least 32 characters.
- `JWT_EXPIRES_IN` — JWT lifetime in seconds.
- `GEMINI_API_KEY` — server-side Gemini Developer API key.
- `GEMINI_MODEL` — Gemini model name; defaults to `gemini-3.5-flash-lite`.

In development, the API also allows the `localhost` and `127.0.0.1` loopback alias of the configured client origin. Never place Gemini, JWT, database, or demo credentials in `VITE_*` variables or the browser bundle.

## Database setup and seeding

From the project root:

```powershell
npm --prefix server run db:generate
npm --prefix server run db:validate
npm --prefix server run db:deploy
```

In development, transaction and demo-account data can be seeded with:

```powershell
$env:DEMO_USER_PASSWORD = "<local-only password>"
npm --prefix server run db:seed
npm --prefix server run db:seed:transactions
Remove-Item Env:DEMO_USER_PASSWORD
```

Replace the example password with a strong, local-only value before running the user seed. The transaction seed contains synthetic records only. Never run either seed command in production.

## Demo accounts

- `admin@webintentos.dev` — ADMIN
- `analyst@webintentos.dev` — ANALYST
- `viewer@webintentos.dev` — VIEWER

The existing Neon deployment target contains records for these demo-account identities. Their passwords were not inspected or changed during deployment preparation. Do not expose login publicly until each account has an individually provisioned production credential. Do not publish, reuse, or configure a development seed password in a deployed environment.

## Development

Run either application from the project root:

```bash
npm run dev:client
npm run dev:server
```

The client can run at `http://localhost:5173` or `http://127.0.0.1:5173` in development; the API allows the configured `CLIENT_ORIGIN` and its loopback alias. The API server defaults to `http://localhost:3000`. Set `VITE_API_URL` in `client/.env` to configure the API base URL; its example value is `http://localhost:3000/api`.

The applications can also be started independently from their own directories with `npm run dev`.

## Main features

- JWT login and role-based navigation
- Database-backed transaction dashboard and filters
- Transaction detail pages
- Gemini interpretation of supported financial-investigation instructions
- Zod validation of structured intent
- Deterministic workflow preview using a fixed action registry
- Explicit approval and confirmation before read-only execution
- Paginated execution history with persisted step results and status
- Transaction investigation reports with saved aggregates and CSV export
- Account settings with authenticated account and session information
- Audit events for workflow planning, execution, report generation, and export

## Gemini and execution safety

Gemini is used only to interpret an instruction. It cannot generate executable actions, access Prisma, or execute SQL. Unsupported requests are rejected. Zod validates every Gemini response. The backend planner independently constructs approved workflow steps, and the execution engine revalidates persisted plans and workflow ownership before any database read.

Workflow execution is read-only. It does not alter transactions, create reports, issue refunds, move money, or perform arbitrary SQL.

Reports are generated from database transaction aggregates and save their filters and aggregate results as a report snapshot. They do not store or export individual transaction details. ADMIN and ANALYST users can generate reports; authenticated users can inspect and export their own saved reports. Workflow history is also scoped to the authenticated owner, including for ADMIN accounts.

Settings displays the authenticated account and client build information. Password changes are not available in the application; users should contact their account administrator for credential help.

## Backend deployment on Render

The root `render.yaml` defines only the backend service. It builds from `server/`, runs pending Prisma migrations with `npm run db:deploy` before starting, and uses `/api/v1/health/ready` as its health check. Automatic deploys are disabled so a deployment starts only when explicitly initiated in Render.

Commands used by the Render service:

```text
Build:       npm ci --include=dev && npm run db:generate && npm run build
Pre-deploy:  npm run db:deploy
Start:       npm start
```

The service uses the Node version in `.node-version`. Render supplies `PORT`; the Express server listens on `0.0.0.0` at that port. The blueprint uses Render's paid Starter (`0.5c-512mb`) plan because Render's pre-deploy command requires a paid web service. Review Render's current pricing before creating the service.

### Render setup

1. Push this repository, including `render.yaml`, to the Git provider connected to Render.
2. In Render, create a **Blueprint** from the repository and review the `webintentos-api` service definition. Do not proceed until you accept the Starter plan's current price.
3. Before the first deploy, set the prompted environment variables:
   - `DATABASE_URL`: existing Neon pooled PostgreSQL URL, with TLS required (typically `sslmode=require`).
   - `DIRECT_URL`: existing Neon direct PostgreSQL URL, with TLS required.
   - `CLIENT_ORIGIN`: exact Vercel frontend origin, for example `https://your-app.vercel.app`, with no path or trailing slash.
   - `GEMINI_API_KEY`: server-side Gemini Developer API key.
4. Confirm Render generated `JWT_SECRET`. Do not replace it with an example or development value. `NODE_ENV`, `JWT_EXPIRES_IN`, and `GEMINI_MODEL` are set by the blueprint. Render provides `PORT`.
5. Confirm the build runs `npm ci --include=dev`, `npm run db:generate`, and `npm run build`; the pre-deploy command is `npm run db:deploy`; and the health check is `/api/v1/health/ready`. Start the deployment manually. This does not seed users or transactions.

Keep all database URLs and API keys in Render's environment settings, not in this repository or any `VITE_*` setting. The existing `.gitignore` excludes `.env` files.

### Database migration and demo-user safety

The only checked-in migration is the initial schema migration; the existing Neon database reported its schema up to date during preparation. `prisma migrate deploy` applies only pending checked-in migrations and is not a reset or seed command. Review Render's migration output before relying on the service.

Do not run `db:seed` or `db:seed:transactions` during deployment. The demo-user seed is opt-in and uses one `DEMO_USER_PASSWORD` for all three fixed demo accounts. For the existing Neon users, use the manual one-time provisioning procedure below instead. This procedure updates password hashes only, validates the expected role for each existing account, and does not create users.

#### One-time production credential provisioning

The script is not part of build, startup, or deployment commands. Run it manually from the Render Shell for the backend service, whose working directory is `server/`. Enter each password at the hidden prompt below; do not put passwords in shell commands, source control, or ordinary Render logs. Use three independently generated, distinct passwords, each at least 16 characters, with at least three of lowercase, uppercase, number, and symbol, and no more than 72 UTF-8 bytes.

```bash
set +x
clear_provisioning_inputs() {
  unset PROVISION_ADMIN_EMAIL PROVISION_ADMIN_PASSWORD
  unset PROVISION_ANALYST_EMAIL PROVISION_ANALYST_PASSWORD
  unset PROVISION_VIEWER_EMAIL PROVISION_VIEWER_PASSWORD
}
trap clear_provisioning_inputs EXIT HUP INT TERM
read -r -p "ADMIN email: " PROVISION_ADMIN_EMAIL
printf "ADMIN password: "
IFS= read -r -s PROVISION_ADMIN_PASSWORD
printf '\n'
read -r -p "ANALYST email: " PROVISION_ANALYST_EMAIL
printf "ANALYST password: "
IFS= read -r -s PROVISION_ANALYST_PASSWORD
printf '\n'
read -r -p "VIEWER email: " PROVISION_VIEWER_EMAIL
printf "VIEWER password: "
IFS= read -r -s PROVISION_VIEWER_PASSWORD
printf '\n'
export PROVISION_ADMIN_EMAIL PROVISION_ADMIN_PASSWORD
export PROVISION_ANALYST_EMAIL PROVISION_ANALYST_PASSWORD
export PROVISION_VIEWER_EMAIL PROVISION_VIEWER_PASSWORD
npm run db:provision-production-users
provision_status=$?
clear_provisioning_inputs
trap - EXIT HUP INT TERM
if [ "$provision_status" -ne 0 ]; then exit "$provision_status"; fi
```

The script requires `NODE_ENV=production`, requires all six variables, and fails without updating anything if an account is missing, has the wrong role, or the input is invalid. It uses bcrypt and a single database transaction. It supplies only the password hash to Prisma; Prisma may also refresh the User `updatedAt` field. Roles, transactions, and workflow records are not changed. Never run this script as part of deployment automation. Afterward, verify login with each newly provisioned account without printing tokens. No production credential provisioning has been performed as part of this preparation.

### Post-deployment smoke checks

Replace `<render-service>` with the deployed Render hostname:

```powershell
$api = "https://<render-service>"
Invoke-RestMethod "$api/api/v1/health"
Invoke-RestMethod "$api/api/v1/health/ready"

$credential = Get-Credential -Message "Use an approved production smoke-test account"
$loginBody = @{
    email = $credential.UserName
    password = $credential.GetNetworkCredential().Password
} | ConvertTo-Json
$login = Invoke-RestMethod "$api/api/v1/auth/login" -Method Post `
    -ContentType "application/json" -Body $loginBody
$headers = @{ Authorization = "Bearer $($login.data.token)" }
Invoke-RestMethod "$api/api/v1/auth/me" -Headers $headers
Invoke-RestMethod "$api/api/v1/transactions?page=1&pageSize=1" -Headers $headers
```

Run the authenticated checks only after approved, individually provisioned credentials are available. Do not run workflow execution as a deployment smoke test.

An optional intent/workflow-planning check requires an approved ADMIN or ANALYST account and writes a workflow and audit record. Perform it only when that test data is acceptable. Keep workflow execution out of release smoke checks. Do not treat deployment as successful until the live readiness endpoint and authenticated API checks succeed.
