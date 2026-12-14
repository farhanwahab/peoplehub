BEGIN;

-- =========================================================
-- MIGRATION 003
-- Add organization ownership to existing Enspirit HRMS data
-- Target database: peoplehub_backup_test ONLY
--
-- Additive migration:
--   * Does not delete or rewrite existing business data.
--   * Does not change primary keys or remove existing foreign keys.
--   * Adds organization_id to four existing HRMS tables.
--   * Assigns all current records to the Enspirit organization.
-- =========================================================

-- 1. Safety checks
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM organizations
        WHERE slug = 'enspirit'
          AND status = 'active'
    ) THEN
        RAISE EXCEPTION
            'Active Enspirit organization not found. Migration stopped.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name IN (
              'employees',
              'leave_requests',
              'hr_leave_requests',
              'employee_documents'
          )
          AND column_name = 'organization_id'
    ) THEN
        RAISE EXCEPTION
            'organization_id already exists on one or more target tables. Migration stopped.';
    END IF;

    IF (SELECT COUNT(*) FROM employees) <> 27
       OR (SELECT COUNT(*) FROM leave_requests) <> 5
       OR (SELECT COUNT(*) FROM hr_leave_requests) <> 2
       OR (SELECT COUNT(*) FROM employee_documents) <> 9
    THEN
        RAISE EXCEPTION
            'Legacy record counts differ from the audited baseline. Migration stopped.';
    END IF;
END $$;


-- 2. Add nullable organization_id columns first.
--    They are populated and validated before being made NOT NULL.
ALTER TABLE employees
    ADD COLUMN organization_id BIGINT;

ALTER TABLE leave_requests
    ADD COLUMN organization_id BIGINT;

ALTER TABLE hr_leave_requests
    ADD COLUMN organization_id BIGINT;

ALTER TABLE employee_documents
    ADD COLUMN organization_id BIGINT;


-- 3. Populate every existing record with the Enspirit organization ID.
UPDATE employees
SET organization_id = (
    SELECT id FROM organizations WHERE slug = 'enspirit'
);

UPDATE leave_requests
SET organization_id = (
    SELECT id FROM organizations WHERE slug = 'enspirit'
);

UPDATE hr_leave_requests
SET organization_id = (
    SELECT id FROM organizations WHERE slug = 'enspirit'
);

UPDATE employee_documents
SET organization_id = (
    SELECT id FROM organizations WHERE slug = 'enspirit'
);


-- 4. Add organization foreign keys.
ALTER TABLE employees
    ADD CONSTRAINT fk_employees_organization
    FOREIGN KEY (organization_id)
    REFERENCES organizations(id);

ALTER TABLE leave_requests
    ADD CONSTRAINT fk_leave_requests_organization
    FOREIGN KEY (organization_id)
    REFERENCES organizations(id);

ALTER TABLE hr_leave_requests
    ADD CONSTRAINT fk_hr_leave_requests_organization
    FOREIGN KEY (organization_id)
    REFERENCES organizations(id);

ALTER TABLE employee_documents
    ADD CONSTRAINT fk_employee_documents_organization
    FOREIGN KEY (organization_id)
    REFERENCES organizations(id);


-- 5. Validate ownership before enforcing NOT NULL.
DO $$
DECLARE
    enspirit_id BIGINT;
BEGIN
    SELECT id INTO enspirit_id
    FROM organizations
    WHERE slug = 'enspirit';

    IF (SELECT COUNT(*) FROM employees
        WHERE organization_id = enspirit_id) <> 27
       OR (SELECT COUNT(*) FROM employees
           WHERE organization_id IS NULL) <> 0
    THEN
        RAISE EXCEPTION
            'Employee organization assignment validation failed.';
    END IF;

    IF (SELECT COUNT(*) FROM leave_requests
        WHERE organization_id = enspirit_id) <> 5
       OR (SELECT COUNT(*) FROM leave_requests
           WHERE organization_id IS NULL) <> 0
    THEN
        RAISE EXCEPTION
            'Leave request organization assignment validation failed.';
    END IF;

    IF (SELECT COUNT(*) FROM hr_leave_requests
        WHERE organization_id = enspirit_id) <> 2
       OR (SELECT COUNT(*) FROM hr_leave_requests
           WHERE organization_id IS NULL) <> 0
    THEN
        RAISE EXCEPTION
            'HR leave request organization assignment validation failed.';
    END IF;

    IF (SELECT COUNT(*) FROM employee_documents
        WHERE organization_id = enspirit_id) <> 9
       OR (SELECT COUNT(*) FROM employee_documents
           WHERE organization_id IS NULL) <> 0
    THEN
        RAISE EXCEPTION
            'Employee document organization assignment validation failed.';
    END IF;
END $$;


-- 6. Make organization ownership mandatory.
ALTER TABLE employees
    ALTER COLUMN organization_id SET NOT NULL;

ALTER TABLE leave_requests
    ALTER COLUMN organization_id SET NOT NULL;

ALTER TABLE hr_leave_requests
    ALTER COLUMN organization_id SET NOT NULL;

ALTER TABLE employee_documents
    ALTER COLUMN organization_id SET NOT NULL;


-- 7. Add indexes for tenant-scoped queries.
CREATE INDEX idx_employees_organization_id
    ON employees(organization_id);

CREATE INDEX idx_leave_requests_organization_id
    ON leave_requests(organization_id);

CREATE INDEX idx_hr_leave_requests_organization_id
    ON hr_leave_requests(organization_id);

CREATE INDEX idx_employee_documents_organization_id
    ON employee_documents(organization_id);


-- 8. Final validation before commit.
DO $$
DECLARE
    enspirit_id BIGINT;
BEGIN
    SELECT id INTO enspirit_id
    FROM organizations
    WHERE slug = 'enspirit';

    IF (SELECT COUNT(*) FROM employees
        WHERE organization_id = enspirit_id) <> 27
       OR (SELECT COUNT(*) FROM leave_requests
           WHERE organization_id = enspirit_id) <> 5
       OR (SELECT COUNT(*) FROM hr_leave_requests
           WHERE organization_id = enspirit_id) <> 2
       OR (SELECT COUNT(*) FROM employee_documents
           WHERE organization_id = enspirit_id) <> 9
    THEN
        RAISE EXCEPTION
            'Final tenant ownership validation failed. Migration rolled back.';
    END IF;
END $$;

COMMIT;
