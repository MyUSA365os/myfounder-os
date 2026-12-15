-- Release gates: permanent legal, compliance and technical release controls. Idempotent.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'command_items_workspace_id_id_key' AND conrelid = 'public.command_items'::regclass
  ) THEN
    ALTER TABLE public.command_items
      ADD CONSTRAINT command_items_workspace_id_id_key UNIQUE (workspace_id, id);
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.release_gates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL DEFAULT private.current_workspace_id() REFERENCES public.workspaces(id) ON DELETE CASCADE,
  project_id uuid,
  command_item_id uuid,
  category text NOT NULL CHECK (category IN ('legal','compliance','contract','privacy','security','financial','platform_policy')),
  risk_level text NOT NULL DEFAULT 'medium' CHECK (risk_level IN ('low','medium','high','critical')),
  status text NOT NULL DEFAULT 'assessing' CHECK (status IN ('assessing','authority_required','approved','rejected','expired','waived')),
  jurisdiction text,
  issue_summary text NOT NULL CHECK (length(btrim(issue_summary)) BETWEEN 1 AND 300),
  decision_summary text,
  ai_assessment text,
  recommended_next_step text,
  required_authority_type text,
  authority_name text,
  human_owner text,
  ai_agent text,
  evidence_url text,
  evidence_note text,
  approved_at date,
  expires_at date,
  review_due_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT release_gates_project_fkey FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects (workspace_id, id) ON DELETE SET NULL (project_id),
  CONSTRAINT release_gates_command_item_fkey FOREIGN KEY (workspace_id, command_item_id)
    REFERENCES public.command_items (workspace_id, id) ON DELETE SET NULL (command_item_id),
  CONSTRAINT release_gates_approved_requires_authority CHECK (
    status <> 'approved' OR (
      authority_name IS NOT NULL AND length(btrim(authority_name)) > 0
      AND evidence_note IS NOT NULL AND length(btrim(evidence_note)) > 0
      AND approved_at IS NOT NULL
    )
  ),
  CONSTRAINT release_gates_waived_requires_authority CHECK (
    status <> 'waived' OR (
      authority_name IS NOT NULL AND length(btrim(authority_name)) > 0
      AND evidence_note IS NOT NULL AND length(btrim(evidence_note)) > 0
    )
  ),
  CONSTRAINT release_gates_authority_type_required CHECK (
    status <> 'authority_required'
    OR (required_authority_type IS NOT NULL AND length(btrim(required_authority_type)) > 0)
  ),
  CONSTRAINT release_gates_expiry_after_approval CHECK (
    expires_at IS NULL OR approved_at IS NULL OR expires_at >= approved_at
  )
);

REVOKE ALL ON public.release_gates FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.release_gates TO authenticated;
GRANT ALL ON public.release_gates TO service_role;
ALTER TABLE public.release_gates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS release_gates_workspace ON public.release_gates;
CREATE POLICY release_gates_workspace ON public.release_gates
  FOR ALL TO authenticated
  USING (workspace_id = (SELECT private.current_workspace_id()))
  WITH CHECK (workspace_id = (SELECT private.current_workspace_id()));

CREATE INDEX IF NOT EXISTS release_gates_workspace_status_idx ON public.release_gates (workspace_id, status, risk_level);
CREATE INDEX IF NOT EXISTS release_gates_project_idx ON public.release_gates (workspace_id, project_id);
CREATE INDEX IF NOT EXISTS release_gates_command_item_idx ON public.release_gates (workspace_id, command_item_id);
CREATE INDEX IF NOT EXISTS release_gates_review_due_idx ON public.release_gates (workspace_id, review_due_at);
CREATE INDEX IF NOT EXISTS release_gates_expires_idx ON public.release_gates (workspace_id, expires_at);

CREATE OR REPLACE FUNCTION private.release_gates_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  item_project uuid;
BEGIN
  NEW.updated_at := now();
  -- A gate linked to a command record follows that record's project.
  IF NEW.command_item_id IS NOT NULL THEN
    SELECT i.project_id INTO item_project
    FROM public.command_items i
    WHERE i.id = NEW.command_item_id AND i.workspace_id = NEW.workspace_id;
    NEW.project_id := COALESCE(item_project, NEW.project_id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.release_gates_before_write() FROM PUBLIC, anon;
CREATE OR REPLACE TRIGGER release_gates_before_write BEFORE INSERT OR UPDATE ON public.release_gates
  FOR EACH ROW EXECUTE FUNCTION private.release_gates_before_write();

-- Command records: keep the evidence rule and add the release gate rule.
CREATE OR REPLACE FUNCTION private.command_items_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.status IN ('verified_live','revenue_producing') THEN
    IF NEW.verification_note IS NULL OR length(btrim(NEW.verification_note)) = 0 THEN
      RAISE EXCEPTION 'Evidence is required before marking work verified live or revenue producing.'
        USING ERRCODE = 'check_violation';
    END IF;
    IF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
      IF EXISTS (
        SELECT 1 FROM public.release_gates g
        WHERE g.workspace_id = NEW.workspace_id
          AND g.command_item_id = NEW.id
          AND (
            g.status IN ('assessing','authority_required','rejected','expired')
            OR (g.status = 'approved' AND g.expires_at IS NOT NULL AND g.expires_at < CURRENT_DATE)
          )
      ) THEN
        RAISE EXCEPTION 'A linked release gate is not cleared. Work cannot be marked verified live or revenue producing until every linked release gate is approved and current, or waived.'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF NEW.verified_at IS NULL THEN
      NEW.verified_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.command_items_before_write() FROM PUBLIC, anon;