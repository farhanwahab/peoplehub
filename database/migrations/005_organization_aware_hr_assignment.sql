BEGIN;

-- ============================================================
-- 1. Add composite unique key to organization memberships
-- ============================================================

ALTER TABLE organization_memberships
ADD CONSTRAINT uq_membership_id_organization
UNIQUE (id, organization_id);


-- ============================================================
-- 2. Add organization-aware HR assignment to employees
-- ============================================================

ALTER TABLE employees
ADD COLUMN assigned_hr_membership_id BIGINT;


-- ============================================================
-- 3. Backfill existing Enspirit HR assignments
-- ============================================================

UPDATE employees e
SET assigned_hr_membership_id = m.id
FROM hr_users hu
JOIN legacy_identity_mappings lim
  ON lim.source_table = 'hr_users'
 AND lim.legacy_id = hu.id
JOIN organization_memberships m
  ON m.user_id = lim.user_id
 AND m.organization_id = lim.organization_id
WHERE e.assigned_hr_id = hu.id
  AND e.organization_id = lim.organization_id
  AND m.role IN ('hr', 'admin');


-- ============================================================
-- 4. Validate existing HR assignment mappings
-- ============================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM employees
        WHERE assigned_hr_id IS NOT NULL
          AND assigned_hr_membership_id IS NULL
    ) THEN
        RAISE EXCEPTION
            'Migration stopped: an existing HR assignment could not be mapped to an organization membership.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM employees e
        LEFT JOIN organization_memberships m
          ON m.id = e.assigned_hr_membership_id
         AND m.organization_id = e.organization_id
        WHERE e.assigned_hr_membership_id IS NOT NULL
          AND (
              m.id IS NULL
              OR m.role NOT IN ('owner', 'admin', 'hr')
          )
    ) THEN
        RAISE EXCEPTION
            'Migration stopped: an employee is assigned to an invalid HR membership.';
    END IF;
END $$;


-- ============================================================
-- 5. Enforce organization-safe HR assignment
-- ============================================================

ALTER TABLE employees
ADD CONSTRAINT fk_employee_assigned_hr_membership
FOREIGN KEY (
    assigned_hr_membership_id,
    organization_id
)
REFERENCES organization_memberships (
    id,
    organization_id
);


-- ============================================================
-- 6. Improve HR employee lookup performance
-- ============================================================

CREATE INDEX idx_employees_assigned_hr_membership
ON employees (
    organization_id,
    assigned_hr_membership_id
);


COMMIT;