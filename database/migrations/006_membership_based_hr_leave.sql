BEGIN;

-- ============================================================
-- MIGRATION 006
-- Make HR leave and leave reviewers organization-membership
-- native, so accounts created after the multi-tenant migration
-- no longer depend on the legacy hr_users table.
--
-- Additive and backward compatible:
--   * Legacy hr_user_id / reviewed_by columns are retained.
--   * Existing rows are backfilled from legacy identities.
--   * New rows identify people by membership ID.
-- ============================================================

-- ============================================================
-- 1. Add membership references
-- ============================================================

ALTER TABLE public.hr_leave_requests
    ADD COLUMN hr_membership_id BIGINT,
    ADD COLUMN reviewed_by_membership_id BIGINT;

ALTER TABLE public.leave_requests
    ADD COLUMN reviewed_by_membership_id BIGINT;


-- ============================================================
-- 2. Backfill HR leave authors through legacy identity mappings
-- ============================================================

UPDATE public.hr_leave_requests lr
SET hr_membership_id = (
    SELECT m.id
    FROM public.hr_users hu
    INNER JOIN public.legacy_identity_mappings lim
        ON lim.source_table = 'hr_users'
       AND lim.legacy_id = hu.id
    INNER JOIN public.organization_memberships m
        ON m.user_id = lim.user_id
       AND m.organization_id = lim.organization_id
       AND m.role IN ('hr', 'admin', 'owner')
    WHERE hu.id = lr.hr_user_id
      AND lim.organization_id = lr.organization_id
    ORDER BY m.id
    LIMIT 1
)
WHERE lr.hr_membership_id IS NULL
  AND lr.hr_user_id IS NOT NULL;


-- Fallback for legacy rows whose identity mapping is missing but
-- whose global user can still be matched by email.
UPDATE public.hr_leave_requests lr
SET hr_membership_id = (
    SELECT m.id
    FROM public.hr_users hu
    INNER JOIN public.users u
        ON LOWER(u.email) = LOWER(hu.email)
    INNER JOIN public.organization_memberships m
        ON m.user_id = u.id
       AND m.organization_id = lr.organization_id
       AND m.role IN ('hr', 'admin', 'owner')
    WHERE hu.id = lr.hr_user_id
    ORDER BY m.id
    LIMIT 1
)
WHERE lr.hr_membership_id IS NULL
  AND lr.hr_user_id IS NOT NULL;


-- ============================================================
-- 3. Backfill HR leave reviewers
-- ============================================================

UPDATE public.hr_leave_requests lr
SET reviewed_by_membership_id = (
    SELECT m.id
    FROM public.hr_users hu
    INNER JOIN public.legacy_identity_mappings lim
        ON lim.source_table = 'hr_users'
       AND lim.legacy_id = hu.id
    INNER JOIN public.organization_memberships m
        ON m.user_id = lim.user_id
       AND m.organization_id = lim.organization_id
       AND m.role IN ('hr', 'admin', 'owner')
    WHERE hu.id = lr.reviewed_by
      AND lim.organization_id = lr.organization_id
    ORDER BY m.id
    LIMIT 1
)
WHERE lr.reviewed_by_membership_id IS NULL
  AND lr.reviewed_by IS NOT NULL;


-- ============================================================
-- 4. Backfill employee leave reviewers
-- ============================================================

UPDATE public.leave_requests lr
SET reviewed_by_membership_id = (
    SELECT m.id
    FROM public.hr_users hu
    INNER JOIN public.legacy_identity_mappings lim
        ON lim.source_table = 'hr_users'
       AND lim.legacy_id = hu.id
    INNER JOIN public.organization_memberships m
        ON m.user_id = lim.user_id
       AND m.organization_id = lim.organization_id
       AND m.role IN ('hr', 'admin', 'owner')
    WHERE hu.id = lr.reviewed_by
      AND lim.organization_id = lr.organization_id
    ORDER BY m.id
    LIMIT 1
)
WHERE lr.reviewed_by_membership_id IS NULL
  AND lr.reviewed_by IS NOT NULL;


-- ============================================================
-- 5. Existing legacy columns become optional
-- ============================================================

ALTER TABLE public.hr_leave_requests
    ALTER COLUMN hr_user_id DROP NOT NULL;


-- Every request must still have an author, either legacy or new.
ALTER TABLE public.hr_leave_requests
    ADD CONSTRAINT chk_hr_leave_author
    CHECK (hr_user_id IS NOT NULL OR hr_membership_id IS NOT NULL);


-- ============================================================
-- 6. Organization-safe foreign keys
-- ============================================================

ALTER TABLE public.hr_leave_requests
    ADD CONSTRAINT fk_hr_leave_hr_membership
    FOREIGN KEY (hr_membership_id, organization_id)
    REFERENCES public.organization_memberships (id, organization_id);

ALTER TABLE public.hr_leave_requests
    ADD CONSTRAINT fk_hr_leave_reviewed_by_membership
    FOREIGN KEY (reviewed_by_membership_id, organization_id)
    REFERENCES public.organization_memberships (id, organization_id);

ALTER TABLE public.leave_requests
    ADD CONSTRAINT fk_leave_reviewed_by_membership
    FOREIGN KEY (reviewed_by_membership_id, organization_id)
    REFERENCES public.organization_memberships (id, organization_id);


-- ============================================================
-- 7. Indexes for queue and history lookups
-- ============================================================

CREATE INDEX idx_hr_leave_requests_hr_membership
    ON public.hr_leave_requests (organization_id, hr_membership_id, created_at DESC);

CREATE INDEX idx_hr_leave_requests_reviewer_membership
    ON public.hr_leave_requests (organization_id, reviewed_by_membership_id);

CREATE INDEX idx_leave_requests_reviewer_membership
    ON public.leave_requests (organization_id, reviewed_by_membership_id);

COMMIT;
