# Database setup and migrations

The application uses PostgreSQL. All schema changes are additive migrations in
`database/migrations/`.

## Two supported paths

### Fresh installation

Use the schema snapshot for the legacy-compatible base, then apply the remaining
migrations that are not already represented in it:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/006_membership_based_hr_leave.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/007_audit_logs.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/008_neutral_employee_codes.sql
```

`schema.sql` is the snapshot taken after migrations `001`-`005`. It includes the
legacy Enspirit tables, global identities, memberships, organization-scoped
records, employee links, and HR assignment columns.

### Existing Enspirit database

Take a full backup first, then apply only the migrations the database has not
run yet. A database at revision `005` runs:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/006_membership_based_hr_leave.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/007_audit_logs.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/008_neutral_employee_codes.sql
```

Migrations `002`, `003`, and parts of `005`/`006` contain one-time backfills and
hard-coded safety checks for the audited Enspirit dataset. They are intentionally
not generic seeders. Do not run them against an unrelated database.

## Migration reference

| File | Purpose |
| --- | --- |
| `001_foundation.sql` | Global users, organizations, memberships, active-organization preference |
| `002_enspirit_identity_migration.sql` | Creates Enspirit and migrates legacy HR/employee identities |
| `003_organization_data_isolation.sql` | Adds and backfills `organization_id` on business tables |
| `004_membership_employee_link.sql` | Links employee memberships to employee profiles |
| `005_organization_aware_hr_assignment.sql` | Membership-based HR assignment with composite tenant FK |
| `006_membership_based_hr_leave.sql` | Membership-based HR leave authors and reviewers |
| `007_audit_logs.sql` | Append-only audit trail |
| `008_neutral_employee_codes.sql` | Neutral trigger-generated employee codes outside Enspirit |

Every migration wraps its work in a transaction and fails closed when its
preconditions are not met.

## Verification

After applying `008`:

```sql
SELECT to_regclass('public.audit_logs');

SELECT indexname
FROM pg_indexes
WHERE tablename = 'audit_logs';

SELECT COUNT(*)
FROM organization_memberships m
LEFT JOIN employees e
  ON e.id = m.employee_id
 AND e.organization_id = m.organization_id
WHERE m.role = 'employee'
  AND e.id IS NULL;
```

The last query must return `0`.
