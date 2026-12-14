-- PeopleHub SaaS - Migration 001
-- Purpose: Add global identities and organization membership foundations.
-- Target: peoplehub_backup_test ONLY.
--
-- IMPORTANT:
-- 1. Take a fresh backup of peoplehub_backup_test before execution.
-- 2. Confirm the Query Tool is connected to peoplehub_backup_test.
-- 3. Review this file before running it.
-- 4. This migration is additive: it does not alter or delete existing tables.
-- 5. Do not run against employee_management_db or any production database.
--
-- This migration deliberately does NOT migrate legacy HR/employee accounts
-- or create the Enspirit organization. Those steps require a separate,
-- reviewed data-mapping migration after identity reconciliation.

BEGIN;

CREATE TABLE public.users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    display_name VARCHAR(150) NOT NULL,
    password_hash VARCHAR(255),
    platform_role VARCHAR(30) NOT NULL DEFAULT 'user',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT users_platform_role_check
        CHECK (platform_role IN ('user', 'platform_super_admin'))
);

-- Global login email uniqueness, case-insensitive.
CREATE UNIQUE INDEX users_email_lower_unique
    ON public.users (LOWER(email));


CREATE TABLE public.organizations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT organizations_slug_unique UNIQUE (slug),
    CONSTRAINT organizations_status_check
        CHECK (status IN ('active', 'suspended'))
);


CREATE TABLE public.organization_memberships (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL,
    organization_id BIGINT NOT NULL,
    role VARCHAR(20) NOT NULL,
    permissions JSONB NOT NULL DEFAULT '{}'::JSONB,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT organization_memberships_user_fk
        FOREIGN KEY (user_id)
        REFERENCES public.users (id)
        ON DELETE RESTRICT,

    CONSTRAINT organization_memberships_organization_fk
        FOREIGN KEY (organization_id)
        REFERENCES public.organizations (id)
        ON DELETE RESTRICT,

    CONSTRAINT organization_memberships_role_check
        CHECK (role IN ('owner', 'admin', 'hr', 'employee')),

    -- Also supports the composite FK from the active-organization preference.
    CONSTRAINT organization_memberships_user_org_unique
        UNIQUE (user_id, organization_id)
);

CREATE INDEX organization_memberships_organization_role_idx
    ON public.organization_memberships (organization_id, role);

CREATE INDEX organization_memberships_user_active_idx
    ON public.organization_memberships (user_id, is_active);


-- This table stores the user's last selected organization as a preference.
-- It is NOT an authorization mechanism. Every request must independently
-- verify an active membership and an active organization server-side.
-- The authenticated session should carry the active organization context.
CREATE TABLE public.user_active_organizations (
    user_id BIGINT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT user_active_organizations_membership_fk
        FOREIGN KEY (user_id, organization_id)
        REFERENCES public.organization_memberships (user_id, organization_id)
        ON DELETE RESTRICT
);

COMMIT;

-- Post-migration verification (run separately after successful execution):
-- SELECT table_name
-- FROM information_schema.tables
-- WHERE table_schema = 'public'
--   AND table_name IN (
--       'users',
--       'organizations',
--       'organization_memberships',
--       'user_active_organizations'
--   )
-- ORDER BY table_name;
