
BEGIN;

-- =========================================================
-- MIGRATION 002
-- Create Enspirit organization and migrate legacy identities
-- Target database: peoplehub_backup_test ONLY
-- =========================================================

-- 1. Safety checks
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM organizations WHERE slug = 'enspirit'
    ) THEN
        RAISE EXCEPTION
            'Enspirit organization already exists. Migration stopped.';
    END IF;

    IF EXISTS (SELECT 1 FROM users)
       OR EXISTS (SELECT 1 FROM organization_memberships)
       OR EXISTS (SELECT 1 FROM user_active_organizations)
    THEN
        RAISE EXCEPTION
            'New identity tables are not empty. Migration stopped.';
    END IF;

    IF (SELECT COUNT(*) FROM hr_users) <> 9
       OR (SELECT COUNT(*) FROM employee_users) <> 7
       OR (SELECT COUNT(*) FROM employees) <> 27
    THEN
        RAISE EXCEPTION
            'Legacy account or employee counts differ from the audited values.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM hr_users
        WHERE LOWER(TRIM(role)) NOT IN ('admin', 'hr')
    ) THEN
        RAISE EXCEPTION
            'Unexpected HR role found. Migration stopped.';
    END IF;
END $$;


-- 2. Prepare a temporary, auditable list of legacy accounts
CREATE TEMP TABLE migration_002_legacy_accounts
ON COMMIT DROP AS

SELECT
    'hr_users'::VARCHAR(30) AS source_table,
    h.id AS legacy_id,
    LOWER(TRIM(h.email)) AS email,
    COALESCE(NULLIF(TRIM(h.full_name), ''), TRIM(h.email))
        AS display_name,
    h.password_hash,
    h.is_active,
    h.must_change_password,
    CASE
        WHEN LOWER(TRIM(h.role)) = 'admin' THEN 'admin'
        ELSE 'hr'
    END::VARCHAR(20) AS membership_role,
    COALESCE(h.permissions, '{}'::jsonb) AS permissions,
    h.employee_id AS legacy_employee_id
FROM hr_users h

UNION ALL

SELECT
    'employee_users'::VARCHAR(30),
    eu.id,
    LOWER(TRIM(eu.email)),
    COALESCE(NULLIF(TRIM(e.name), ''), TRIM(eu.email)),
    eu.password_hash,
    eu.is_active,
    eu.must_change_password,
    'employee'::VARCHAR(20),
    COALESCE(eu.permissions, '{}'::jsonb),
    eu.employee_id
FROM employee_users eu
JOIN employees e ON e.id = eu.employee_id;


-- 3. Validate normalized email uniqueness again
DO $$
BEGIN
    IF EXISTS (
        SELECT email
        FROM migration_002_legacy_accounts
        GROUP BY email
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Duplicate normalized login emails found. Migration stopped.';
    END IF;

    IF (SELECT COUNT(*) FROM migration_002_legacy_accounts) <> 16 THEN
        RAISE EXCEPTION
            'Expected 16 legacy accounts. Migration stopped.';
    END IF;
END $$;


-- 4. Create Enspirit organization
CREATE TEMP TABLE migration_002_org_context (
    organization_id BIGINT
) ON COMMIT DROP;

WITH new_org AS (
    INSERT INTO organizations (name, slug, status)
    VALUES ('Enspirit', 'enspirit', 'active')
    RETURNING id
)
INSERT INTO migration_002_org_context (organization_id)
SELECT id FROM new_org;


-- 5. Create an explicit mapping between legacy accounts and global users
CREATE TABLE legacy_identity_mappings (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_table VARCHAR(30) NOT NULL
        CHECK (source_table IN ('hr_users', 'employee_users')),
    legacy_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL REFERENCES users(id),
    organization_id BIGINT NOT NULL REFERENCES organizations(id),
    legacy_employee_id INTEGER REFERENCES employees(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (source_table, legacy_id)
);

CREATE INDEX idx_legacy_identity_user
    ON legacy_identity_mappings(user_id);

CREATE INDEX idx_legacy_identity_org
    ON legacy_identity_mappings(organization_id);


-- 6. Create global user identities
INSERT INTO users (
    email,
    display_name,
    password_hash,
    is_active,
    must_change_password
)
SELECT
    email,
    display_name,
    password_hash,
    is_active,
    must_change_password
FROM migration_002_legacy_accounts;


-- 7. Create Enspirit organization memberships
INSERT INTO organization_memberships (
    user_id,
    organization_id,
    role,
    permissions,
    is_active
)
SELECT
    u.id,
    o.organization_id,
    a.membership_role,
    a.permissions,
    a.is_active
FROM migration_002_legacy_accounts a
JOIN users u
    ON LOWER(u.email) = a.email
CROSS JOIN migration_002_org_context o;


-- 8. Save the legacy account-to-user mappings
INSERT INTO legacy_identity_mappings (
    source_table,
    legacy_id,
    user_id,
    organization_id,
    legacy_employee_id
)
SELECT
    a.source_table,
    a.legacy_id,
    u.id,
    o.organization_id,
    a.legacy_employee_id
FROM migration_002_legacy_accounts a
JOIN users u
    ON LOWER(u.email) = a.email
CROSS JOIN migration_002_org_context o;


-- 9. Set Enspirit as each user's initial active organization
INSERT INTO user_active_organizations (
    user_id,
    organization_id
)
SELECT
    m.user_id,
    m.organization_id
FROM organization_memberships m
CROSS JOIN migration_002_org_context o
WHERE m.organization_id = o.organization_id;


-- 10. Final validation before commit
DO $$
DECLARE
    user_count INTEGER;
    membership_count INTEGER;
    mapping_count INTEGER;
    active_org_count INTEGER;
    linked_employee_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO user_count FROM users;

    SELECT COUNT(*) INTO membership_count
    FROM organization_memberships;

    SELECT COUNT(*) INTO mapping_count
    FROM legacy_identity_mappings;

    SELECT COUNT(*) INTO active_org_count
    FROM user_active_organizations;

    SELECT COUNT(*) INTO linked_employee_count
    FROM legacy_identity_mappings
    WHERE legacy_employee_id IS NOT NULL;

    IF user_count <> 16
       OR membership_count <> 16
       OR mapping_count <> 16
       OR active_org_count <> 16
       OR linked_employee_count <> 14
    THEN
        RAISE EXCEPTION
            'Migration validation failed. Users %, memberships %, mappings %, active orgs %, linked employees %.',
            user_count,
            membership_count,
            mapping_count,
            active_org_count,
            linked_employee_count;
    END IF;
END $$;

COMMIT;
