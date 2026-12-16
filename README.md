# PeopleHub

[![CI](https://github.com/farhanwahab/peoplehub/actions/workflows/ci.yml/badge.svg)](https://github.com/farhanwahab/peoplehub/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live_demo-peoplehub--alpha.vercel.app-000000?logo=vercel)](https://peoplehub-alpha.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)](https://nextjs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14%2B-336791?logo=postgresql&logoColor=white)](https://www.postgresql.org)

**Live demo:** <https://peoplehub-alpha.vercel.app>

The public demo uses a fresh Neon database. Sign up to create your own isolated
workspace; the registering user becomes its Owner.

PeopleHub is a multi-tenant workforce management platform. Any organization can
register a workspace, and its founder becomes the Owner. Owners, Admins, HR
members, and employees each get a role-scoped experience, while every record is
isolated by organization.

The project also preserves the original single-tenant **Enspirit HRMS** data and
workflows. Legacy HR and employee accounts continue to work through membership
mappings while new accounts use the global identity model.

## Highlights

- **Organization-scoped RBAC** across Owner, Admin, HR, and Employee roles, with
  database foreign keys and request-level checks enforcing tenant isolation.
- **Multi-workspace identities:** one person can hold different roles in
  different organizations and switch workspaces without leaking data.
- **Complete HR lifecycle:** departments, designations, HR accounts and
  permissions, employee onboarding, forced password changes, leave routing,
  document management, and Admin deactivation.
- **Security hardening:** bcrypt password hashing, JWT sessions, login and
  signup rate limiting, strict security headers/CSP, and an append-only audit
  trail.
- **Tested end to end:** CI starts PostgreSQL, applies the schema and
  migrations, builds the app, and runs a 31-check HTTP regression suite.

## Screenshots

| Owner workspace | Employee directory |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Employees](docs/screenshots/employees.png) |

| Leave review | Employee portal |
| --- | --- |
| ![Leave requests](docs/screenshots/leave-requests.png) | ![Employee portal](docs/screenshots/employee-portal.png) |

<details>
<summary>More screenshots</summary>

| Landing page | Sign in |
| --- | --- |
| ![Landing page](docs/screenshots/landing.png) | ![Sign in](docs/screenshots/signin.png) |

| Organization settings | Employee leave |
| --- | --- |
| ![Organization settings](docs/screenshots/organization-settings.png) | ![Employee leave](docs/screenshots/employee-leave.png) |

</details>

## Roles

| Capability | Owner | Admin | HR | Employee |
| --- | --- | --- | --- | --- |
| Workspace dashboard | Yes | Yes | Yes | No |
| Department/designation management | Yes | Yes | No | No |
| Organization profile | Yes | Yes | No | No |
| Create/manage HR accounts | Yes | Yes | No | No |
| Create/deactivate Admin accounts | Yes | No | No | No |
| Create employees | Yes | Yes | With permission | No |
| Manage assigned employees | Yes | Yes | Own assignees | No |
| Review employee leave | Yes | Yes | Own assignees | No |
| Submit leave | No | No | Yes | Yes |
| Review HR leave | Yes | Yes | No | No |
| Employee portal | No | No | No | Yes |

Owners and Admins share administrative access except that only an Owner can
create or deactivate Admin accounts. HR permissions are stored per membership
and are assigned by an Owner or Admin.

## Architecture

- **Next.js 16** App Router, React 19, TypeScript, Tailwind CSS 4.
- **PostgreSQL** accessed through `pg` with a shared connection pool.
- **Auth.js (NextAuth v5)** credentials provider with JWT sessions.
- `organization_memberships` is the authorization source of truth. A user may
  belong to several organizations with a different role in each.
- The active organization preference in `user_active_organizations` is only a
  preference; every request re-validates the membership and organization.
- Legacy `hr_users` and `employee_users` rows are linked through
  `legacy_identity_mappings` and remain read-compatible.
- Security-sensitive actions are written to `audit_logs`.
- Login and account-creation endpoints use a process-local fixed-window rate
  limiter (see [Security notes](#security-notes)).

## Requirements

- Node.js 20.9 or newer
- PostgreSQL 14 or newer
- npm 10 or newer

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a database and a least-privileged application role.

3. Copy the environment template and fill in real values:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   Generate `AUTH_SECRET` with `openssl rand -base64 32`, or any
   cryptographically secure 32-byte random value.

4. Apply the database schema. See [`database/README.md`](database/README.md)
   for the two supported paths:

   - A fresh installation starts from `schema.sql`, then applies migrations
     `006`, `007`, and `008`.
   - An existing Enspirit database applies only the migrations it has not run
     yet, ending with `006`, `007`, and `008`.

5. Start the development server:

   ```bash
   npm run dev
   ```

   Open <http://localhost:3000>. Sign up to create the first organization; the
   registering user becomes its Owner.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | One of these | Full PostgreSQL URL; takes precedence over `PG*` |
| `PGHOST` | One of these | PostgreSQL host |
| `PGPORT` | One of these | PostgreSQL port |
| `PGDATABASE` | One of these | Database name |
| `PGUSER` | One of these | Database user |
| `PGPASSWORD` | One of these | Database password |
| `PGSSL` | No | Set to `true` to enable TLS for `PG*` connections |
| `PGSSL_REJECT_UNAUTHORIZED` | No | Set to `false` only for self-signed certificates |
| `AUTH_SECRET` | Yes | Auth.js JWT/session encryption secret |
| `AUTH_URL` | No | Canonical public URL of the deployment |
| `AUTH_TRUST_HOST` | No | Trust `X-Forwarded-*` headers from a reverse proxy |
| `RATE_LIMIT_DISABLED` | No | Disables rate limiting for automated tests only |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and create a production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run test:e2e` | Run the HTTP end-to-end test against a running app |

## End-to-end test

`scripts/e2e.mjs` drives the public HTTP API end to end. It registers two
organizations, creates Admin/HR/employee accounts, completes forced password
changes, exercises permissions, leave review, documents, cross-organization
isolation, workspace switching, and Admin deactivation.

Run it only against a disposable database, never against production:

```powershell
# Terminal 1: point .env.local at a disposable test database, then:
$env:RATE_LIMIT_DISABLED="true"
npm run dev -- --port 3001

# Terminal 2: run the test.
$env:E2E_BASE_URL="http://localhost:3001"
npm run test:e2e
```

`RATE_LIMIT_DISABLED` must be set on the server process, not the test process.
Omit it to exercise the real login limiter, but then use a fresh test database
and wait for the limiter window to expire between runs.

## Security notes

- **HTTPS is required in production.** HSTS is sent only in production builds.
  Terminate TLS at a trusted reverse proxy and forward the client IP in
  `X-Forwarded-For`.
- **Rate limiting is per Node.js process.** A single instance is protected. If
  you run multiple instances, enforce limits in a shared store or at the edge.
- **CSP uses `unsafe-inline` for scripts** because Next.js emits inline
  bootstrap scripts and most routes are statically prerendered. Tightening this
  to a nonce-based policy would make those routes dynamic. All other CSP
  directives are locked to same-origin resources.
- **Audit logs** record sign-in outcomes, organization changes, account
  lifecycle events, permission changes, employee changes, and leave decisions.
  They intentionally do not cascade-delete with users or organizations.
- **Employee documents and photos** are stored in PostgreSQL and served only
  through organization-scoped API routes.
- **First sign-in** for Owner-created Admin accounts and HR-created employee
  accounts forces a password change before the workspace is accessible.

## Deployment

The public demo runs on Vercel with a Neon PostgreSQL database. The complete
walkthrough — schema migration, environment variables, deployment, and
post-deploy verification — is in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Production checklist:

1. Provision PostgreSQL and take a backup before applying migrations.
2. Set a strong `AUTH_SECRET`; never reuse the example value.
3. Apply the schema, then migrations `006`, `007`, and `008`.
4. Run `npm ci`, `npm run lint`, and `npm run build`.
5. Set `DATABASE_URL` (or the `PG*` variables) and `AUTH_URL` in the host.
6. Serve over HTTPS and run `npm run test:e2e` against the public URL.
7. Configure log collection for application and audit log retention.
8. Restrict database network access to the application hosts.

## Repository layout

```text
app/                  App Router pages and API route handlers
components/           Shared client components
docs/                 Deployment guide
lib/                  Authentication, database, validation, audit, rate limiting
database/migrations/  Additive schema migrations
scripts/              HTTP end-to-end regression test
proxy.ts              Role-aware page routing
schema.sql            Postgres schema snapshot (pre-migration 006)
```

## Known limitations

- Audit logs are write-only in the UI; there is no admin audit viewer yet.
- Rate limiting state is not shared across processes.
- Legacy Enspirit migrations contain hard-coded audited row-count checks and
  are not intended for arbitrary databases.
