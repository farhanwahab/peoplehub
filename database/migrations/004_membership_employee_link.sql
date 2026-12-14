BEGIN;

-- ============================================================
-- 1. Add employee reference to organization memberships
-- ============================================================

ALTER TABLE organization_memberships
ADD COLUMN employee_id INTEGER;


-- ============================================================
-- 2. Backfill existing Enspirit employee memberships
-- ============================================================

UPDATE organization_memberships m
SET employee_id = lim.legacy_employee_id
FROM legacy_identity_mappings lim
WHERE lim.user_id = m.user_id
  AND lim.organization_id = m.organization_id
  AND lim.source_table = 'employee_users'
  AND m.role = 'employee'
  AND lim.legacy_employee_id IS NOT NULL;


-- ============================================================
-- 3. Validate existing employee membership mappings
-- ============================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM organization_memberships m
        LEFT JOIN employees e
          ON e.id = m.employee_id
         AND e.organization_id = m.organization_id
        WHERE m.role = 'employee'
          AND (
              m.employee_id IS NULL
              OR e.id IS NULL
          )
    ) THEN
        RAISE EXCEPTION
            'Migration stopped: an employee membership has no valid employee profile in its organization.';
    END IF;

   
END $$;


-- ============================================================
-- 4. Create a composite unique key on employees
-- ============================================================

ALTER TABLE employees
ADD CONSTRAINT employees_id_organization_id_key
UNIQUE (id, organization_id);


-- ============================================================
-- 5. Link employee membership to its organization profile
-- ============================================================

ALTER TABLE organization_memberships
ADD CONSTRAINT fk_membership_employee_organization
FOREIGN KEY (employee_id, organization_id)
REFERENCES employees (id, organization_id);


-- ============================================================
-- 6. Prevent duplicate employee-profile assignments
-- ============================================================

CREATE UNIQUE INDEX idx_membership_org_employee_unique
ON organization_memberships (organization_id, employee_id)
WHERE employee_id IS NOT NULL;


-- ============================================================
-- 7. Enforce employee-role relationship
-- ============================================================

ALTER TABLE organization_memberships
ADD CONSTRAINT chk_membership_employee_role
CHECK (
    role <> 'employee' OR employee_id IS NOT NULL
);


-- ============================================================
-- 8. Replace global employee email uniqueness
-- ============================================================

DO $$
DECLARE
    constraint_name TEXT;
BEGIN
    FOR constraint_name IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.employees'::regclass
          AND contype = 'u'
          AND pg_get_constraintdef(oid) = 'UNIQUE (email)'
    LOOP
        EXECUTE format(
            'ALTER TABLE public.employees DROP CONSTRAINT %I',
            constraint_name
        );
    END LOOP;
END $$;

CREATE UNIQUE INDEX idx_employees_org_email_unique
ON employees (organization_id, LOWER(email));


-- ============================================================
-- 9. Make employee codes organization-specific
-- ============================================================



COMMIT;