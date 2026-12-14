# Deploying PeopleHub

This guide deploys the public demo to **Vercel** with a free **Neon**
PostgreSQL database. The same application can run on any Node.js host with a
PostgreSQL 14+ database.

> **Never deploy the local Enspirit data.** The public demo must use a fresh
> database containing only the schema and demo accounts created through the
> signup flow. Real employee records, photos, and documents must stay local.

## 1. Create the Neon database

1. Create a free project at <https://neon.tech> (or add the Neon integration
   from the Vercel Marketplace).
2. In Neon, open **Connect** and copy both connection strings:
   - **Pooled connection** — used by the Vercel application.
   - **Direct/unpooled connection** — used for schema migrations.
3. Keep `sslmode=require` in both URLs.

A Neon URL looks like:

```text
postgresql://user:password@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require
```

## 2. Apply the schema and migrations

Run these commands from the repository root with the **unpooled** URL:

```powershell
$env:PGURL = "postgresql://...@ep-xxx.region.aws.neon.tech/neondb?sslmode=require"

psql $env:PGURL -v ON_ERROR_STOP=1 -f schema.sql
psql $env:PGURL -v ON_ERROR_STOP=1 -f database/migrations/006_membership_based_hr_leave.sql
psql $env:PGURL -v ON_ERROR_STOP=1 -f database/migrations/007_audit_logs.sql
psql $env:PGURL -v ON_ERROR_STOP=1 -f database/migrations/008_neutral_employee_codes.sql
```

The order matters. `006` is not idempotent, so apply it exactly once to a
fresh database. Verify the result:

```powershell
psql $env:PGURL -c "SELECT to_regclass('public.audit_logs');"
psql $env:PGURL -c "SELECT COUNT(*) FROM organization_memberships;"
```

Both should return a value without errors (`audit_logs` is empty until the
first audited action).

## 3. Push the repository to GitHub

The repository already contains a `.gitignore` that excludes `.env`,
`.env.local`, build output, dependencies, uploads, and backups.

```powershell
git init
git add .
git commit -m "Build multi-tenant PeopleHub HR platform"
git branch -M main
git remote add origin https://github.com/<your-account>/peoplehub.git
git push -u origin main
```

## 4. Import the project into Vercel

1. In Vercel, choose **Add New → Project** and import the GitHub repository.
2. Framework preset: **Next.js** (auto-detected).
3. Add the environment variables below for **Production**, **Preview**, and
   **Development** as appropriate:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Neon **pooled** connection string |
| `AUTH_SECRET` | A 32-byte random secret (`openssl rand -base64 32`) |
| `AUTH_URL` | `https://<your-project>.vercel.app` after the first deploy |

4. Deploy. After Vercel assigns the production domain, update `AUTH_URL` to
   that exact HTTPS URL and redeploy.

`DATABASE_URL` takes precedence over the individual `PG*` variables. TLS is
enabled automatically when the URL contains `sslmode=require`.

## 5. Verify the deployment

Run the HTTP end-to-end test against the public URL:

```powershell
$env:E2E_BASE_URL = "https://<your-project>.vercel.app"
npm run test:e2e
```

The test creates two disposable organizations. To keep the demo database
clean, remove rows whose organization slug starts with `e2e-` after a
successful run. Use the Neon SQL editor or the unpooled URL:

```sql
DELETE FROM organizations WHERE slug LIKE 'e2e-%';
```

Then manually verify:

- Sign up a new organization and confirm the founder becomes Owner.
- Create an Admin and sign in with the temporary password; the forced password
  change must appear.
- Create an HR account, assign an employee, submit leave, and approve it.
- Sign in as the employee and confirm the portal, leave, and documents work.
- Confirm a second organization cannot see the first organization's data.

## 6. Post-deployment checklist

- [ ] `AUTH_URL` matches the public HTTPS domain.
- [ ] `AUTH_SECRET` is unique and not the development value.
- [ ] The Neon database contains no real employee data.
- [ ] The E2E run passed against the deployed URL.
- [ ] Vercel deployment logs show no database or auth errors.
- [ ] The GitHub repository is public and the README links to the live demo.

## Operational notes

- **Neon connection limits:** the pooled URL is required for Vercel's
  serverless functions. The app creates one `pg` pool per function instance.
- **Rate limiting:** the built-in limiter is process-local. Vercel may run
  multiple function instances, so edge or shared-store rate limiting is a
  future production improvement.
- **File uploads:** each document upload is limited to 4 MB and sent one file
  per request to stay below Vercel's 4.5 MB serverless body limit. Files are
  stored in PostgreSQL and served through organization-scoped API routes.
- **Backups:** use Neon's point-in-time restore or take a `pg_dump` before
  schema changes.
