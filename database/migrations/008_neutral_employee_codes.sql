BEGIN;

-- ============================================================
-- MIGRATION 008
-- Generate organization-neutral employee codes.
--
-- The legacy Enspirit organization keeps its historical
-- "enspirit_employee_<id>" format. Trigger-generated codes in
-- any other organization use "employee_<id>".
--
-- Explicitly supplied codes and existing employee codes are not
-- modified.
-- ============================================================

CREATE OR REPLACE FUNCTION public.set_employee_code()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  organization_slug TEXT;
BEGIN
  IF NEW.employee_code IS NULL OR NEW.employee_code = '' THEN
    SELECT o.slug
    INTO organization_slug
    FROM public.organizations o
    WHERE o.id = NEW.organization_id;

    IF organization_slug = 'enspirit' THEN
      NEW.employee_code := 'enspirit_employee_' || NEW.id::text;
    ELSE
      NEW.employee_code := 'employee_' || NEW.id::text;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMIT;
