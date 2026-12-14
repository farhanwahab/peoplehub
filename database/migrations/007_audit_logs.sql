BEGIN;

-- ============================================================
-- MIGRATION 007
-- Add an append-only audit trail for security-sensitive actions.
--
-- Audit rows intentionally keep nullable references and do not use
-- cascading deletes: removing an account or organization must not
-- erase the history of what happened.
-- ============================================================

CREATE TABLE public.audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    organization_id BIGINT,
    actor_user_id BIGINT,
    actor_membership_id BIGINT,

    action VARCHAR(80) NOT NULL,
    target_type VARCHAR(60),
    target_id TEXT,

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    ip_address VARCHAR(64),
    user_agent VARCHAR(512),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT audit_logs_organization_fk
        FOREIGN KEY (organization_id)
        REFERENCES public.organizations (id)
        ON DELETE SET NULL,

    CONSTRAINT audit_logs_actor_user_fk
        FOREIGN KEY (actor_user_id)
        REFERENCES public.users (id)
        ON DELETE SET NULL,

    CONSTRAINT audit_logs_action_not_blank
        CHECK (LENGTH(TRIM(action)) > 0)
);

CREATE INDEX idx_audit_logs_organization_created
    ON public.audit_logs (organization_id, created_at DESC);

CREATE INDEX idx_audit_logs_actor_created
    ON public.audit_logs (actor_user_id, created_at DESC);

CREATE INDEX idx_audit_logs_action_created
    ON public.audit_logs (action, created_at DESC);

COMMIT;
