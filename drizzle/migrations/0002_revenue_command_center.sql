-- Revenue Command Center: idempotent foundation.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.current_workspace_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT w.id FROM public.workspaces w WHERE w.owner_id = (SELECT auth.uid()) ORDER BY w.created_at LIMIT 1;
$$;
REVOKE ALL ON FUNCTION private.current_workspace_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_workspace_id() TO authenticated;

CREATE OR REPLACE FUNCTION private.command_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.command_touch_updated_at() FROM PUBLIC, anon;

-- 1. business_projects
CREATE TABLE IF NOT EXISTS public.business_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL DEFAULT private.current_workspace_id() REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 80),
  project_type text NOT NULL DEFAULT 'owned_business' CHECK (project_type IN ('owned_business','client','partner','internal')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('planning','active','paused','archived')),
  description text,
  website_url text,
  human_owner text,
  primary_ai_agent text,
  priority smallint NOT NULL DEFAULT 3 CHECK (priority BETWEEN 1 AND 4),
  revenue_model text,
  current_mrr_cents bigint NOT NULL DEFAULT 0 CHECK (current_mrr_cents >= 0),
  current_one_time_revenue_cents bigint NOT NULL DEFAULT 0 CHECK (current_one_time_revenue_cents >= 0),
  revenue_goal_cents bigint CHECK (revenue_goal_cents IS NULL OR revenue_goal_cents >= 0),
  color text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT business_projects_workspace_slug_key UNIQUE (workspace_id, slug),
  CONSTRAINT business_projects_workspace_id_id_key UNIQUE (workspace_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_projects TO authenticated;
GRANT ALL ON public.business_projects TO service_role;
ALTER TABLE public.business_projects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS business_projects_workspace ON public.business_projects;
CREATE POLICY business_projects_workspace ON public.business_projects
  FOR ALL TO authenticated
  USING (workspace_id = (SELECT private.current_workspace_id()))
  WITH CHECK (workspace_id = (SELECT private.current_workspace_id()));
CREATE INDEX IF NOT EXISTS business_projects_workspace_order_idx ON public.business_projects (workspace_id, status, priority, sort_order);
CREATE OR REPLACE TRIGGER business_projects_touch BEFORE UPDATE ON public.business_projects
  FOR EACH ROW EXECUTE FUNCTION private.command_touch_updated_at();

-- 2. command_items
CREATE TABLE IF NOT EXISTS public.command_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL DEFAULT private.current_workspace_id() REFERENCES public.workspaces(id) ON DELETE CASCADE,
  project_id uuid,
  item_type text NOT NULL CHECK (item_type IN ('offer','prospect','partner','campaign','follow_up','appointment','revenue_goal','incident','next_action','client_delivery')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  summary text,
  status text NOT NULL DEFAULT 'idea' CHECK (status IN ('idea','researched','approved','ready','in_progress','blocked','built','tested','deployed','verified_live','revenue_producing','completed','paused','cancelled')),
  priority smallint NOT NULL DEFAULT 3 CHECK (priority BETWEEN 1 AND 4),
  human_owner text,
  ai_agent text,
  next_action text,
  due_date date,
  blocked_reason text,
  blocker_category text CHECK (blocker_category IS NULL OR blocker_category IN ('legal','technical','access','financial','operational','compliance','security')),
  revenue_type text NOT NULL DEFAULT 'none' CHECK (revenue_type IN ('none','recurring','one_time','mixed')),
  revenue_potential_cents bigint NOT NULL DEFAULT 0 CHECK (revenue_potential_cents >= 0),
  recurring_revenue_cents bigint NOT NULL DEFAULT 0 CHECK (recurring_revenue_cents >= 0),
  one_time_revenue_cents bigint NOT NULL DEFAULT 0 CHECK (one_time_revenue_cents >= 0),
  probability_pct smallint NOT NULL DEFAULT 0 CHECK (probability_pct BETWEEN 0 AND 100),
  delivery_mode text NOT NULL DEFAULT 'async' CHECK (delivery_mode IN ('async','virtual','phone','webinar')),
  approval_required boolean NOT NULL DEFAULT false,
  approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
  source_system text,
  external_ref text,
  reference_url text,
  verification_note text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT command_items_project_fkey FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects (workspace_id, id) ON DELETE SET NULL (project_id),
  CONSTRAINT command_items_evidence_required CHECK (
    status NOT IN ('verified_live','revenue_producing')
    OR (verification_note IS NOT NULL AND length(btrim(verification_note)) > 0 AND verified_at IS NOT NULL)
  )
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.command_items TO authenticated;
GRANT ALL ON public.command_items TO service_role;
ALTER TABLE public.command_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS command_items_workspace ON public.command_items;
CREATE POLICY command_items_workspace ON public.command_items
  FOR ALL TO authenticated
  USING (workspace_id = (SELECT private.current_workspace_id()))
  WITH CHECK (workspace_id = (SELECT private.current_workspace_id()));
CREATE INDEX IF NOT EXISTS command_items_workspace_status_idx ON public.command_items (workspace_id, status);
CREATE INDEX IF NOT EXISTS command_items_workspace_due_idx ON public.command_items (workspace_id, due_date);
CREATE INDEX IF NOT EXISTS command_items_project_idx ON public.command_items (workspace_id, project_id);
CREATE INDEX IF NOT EXISTS command_items_priority_revenue_idx ON public.command_items (workspace_id, priority, revenue_potential_cents DESC);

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
    IF NEW.verified_at IS NULL THEN
      NEW.verified_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.command_items_before_write() FROM PUBLIC, anon;
CREATE OR REPLACE TRIGGER command_items_before_write BEFORE INSERT OR UPDATE ON public.command_items
  FOR EACH ROW EXECUTE FUNCTION private.command_items_before_write();

-- 3. roadblocks
CREATE TABLE IF NOT EXISTS public.roadblocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL DEFAULT private.current_workspace_id() REFERENCES public.workspaces(id) ON DELETE CASCADE,
  project_id uuid,
  category text NOT NULL CHECK (category IN ('legal','technical','access','financial','operational','compliance','security')),
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('critical','high','medium','low')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','waiting_on_authority','resolved')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  details text,
  impact text,
  permanent_fix text,
  recurrence_prevention text,
  authority_required text,
  human_owner text,
  ai_agent text,
  next_action text,
  target_date date,
  evidence_url text,
  evidence_note text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT roadblocks_project_fkey FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects (workspace_id, id) ON DELETE SET NULL (project_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roadblocks TO authenticated;
GRANT ALL ON public.roadblocks TO service_role;
ALTER TABLE public.roadblocks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS roadblocks_workspace ON public.roadblocks;
CREATE POLICY roadblocks_workspace ON public.roadblocks
  FOR ALL TO authenticated
  USING (workspace_id = (SELECT private.current_workspace_id()))
  WITH CHECK (workspace_id = (SELECT private.current_workspace_id()));
CREATE INDEX IF NOT EXISTS roadblocks_workspace_status_idx ON public.roadblocks (workspace_id, status, severity);
CREATE INDEX IF NOT EXISTS roadblocks_workspace_target_idx ON public.roadblocks (workspace_id, target_date);
CREATE INDEX IF NOT EXISTS roadblocks_project_idx ON public.roadblocks (workspace_id, project_id);

CREATE OR REPLACE FUNCTION private.roadblocks_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.status = 'resolved' THEN
    IF NEW.resolved_at IS NULL THEN NEW.resolved_at := now(); END IF;
  ELSE
    NEW.resolved_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.roadblocks_before_write() FROM PUBLIC, anon;
CREATE OR REPLACE TRIGGER roadblocks_before_write BEFORE INSERT OR UPDATE ON public.roadblocks
  FOR EACH ROW EXECUTE FUNCTION private.roadblocks_before_write();

-- 4. command_templates
CREATE TABLE IF NOT EXISTS public.command_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL DEFAULT private.current_workspace_id() REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  template_type text NOT NULL CHECK (template_type IN ('offer','prospect','partner','campaign','follow_up','appointment','revenue_goal','incident','next_action','client_delivery')),
  description text,
  default_fields jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(default_fields) = 'object'),
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(checklist) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT command_templates_workspace_name_key UNIQUE (workspace_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.command_templates TO authenticated;
GRANT ALL ON public.command_templates TO service_role;
ALTER TABLE public.command_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS command_templates_workspace ON public.command_templates;
CREATE POLICY command_templates_workspace ON public.command_templates
  FOR ALL TO authenticated
  USING (workspace_id = (SELECT private.current_workspace_id()))
  WITH CHECK (workspace_id = (SELECT private.current_workspace_id()));
CREATE OR REPLACE TRIGGER command_templates_touch BEFORE UPDATE ON public.command_templates
  FOR EACH ROW EXECUTE FUNCTION private.command_touch_updated_at();

-- Starting templates for each existing workspace (no revenue amounts).
INSERT INTO public.command_templates (workspace_id, name, template_type, description, default_fields, checklist)
SELECT w.id, t.name, t.template_type, t.description, t.default_fields::jsonb, t.checklist::jsonb
FROM public.workspaces w
CROSS JOIN (VALUES
  ('Offer Launch', 'offer', 'Take an offer from idea to verified live.',
   '{"delivery_mode":"async","approval_required":true,"next_action":"Define the outcome, price and who it is for"}',
   '["Define the outcome, price and who it is for","Research demand and comparable offers","Get owner approval on offer and price","Build the offer page and checkout","Test the full purchase path","Deploy and record evidence of the live page","Confirm the first payment before marking revenue producing"]'),
  ('Campaign Launch', 'campaign', 'Plan, build and verify a tracked campaign.',
   '{"delivery_mode":"async","approval_required":true,"next_action":"Choose the audience, offer and tracked link"}',
   '["Choose the audience, offer and tracked link","Draft copy and creative","Get owner approval on copy and budget","Build and test tracking end to end","Launch and record evidence it is live","Review leads and booked calls after the first week"]'),
  ('Partner Launch', 'partner', 'Bring a partner from first conversation to an active agreement.',
   '{"delivery_mode":"virtual","approval_required":true,"next_action":"Confirm partner fit and the shared goal"}',
   '["Confirm partner fit and the shared goal","Agree terms and who owns what","Get owner approval on terms","Set up shared access and tracking","Run the first joint action","Record evidence of the first result"]'),
  ('Outreach Sequence', 'follow_up', 'A consent-aware outreach sequence with owner approval before sending.',
   '{"delivery_mode":"async","approval_required":true,"next_action":"Build the list and confirm consent and do-not-contact status"}',
   '["Build the list and confirm consent and do-not-contact status","Draft each message in the sequence","Get owner approval before anything is sent","Send and log replies in uGotLeads","Book calls by phone or virtual meeting","Record outcomes and next follow-up"]'),
  ('Client Delivery', 'client_delivery', 'Deliver client work remotely and verify it with evidence.',
   '{"delivery_mode":"virtual","approval_required":false,"next_action":"Confirm scope, deadline and access"}',
   '["Confirm scope, deadline and access","Build the deliverable","Test against the agreed scope","Deliver and walk the client through it remotely","Record evidence of delivery and client sign-off"]')
) AS t(name, template_type, description, default_fields, checklist)
ON CONFLICT (workspace_id, name) DO NOTHING;