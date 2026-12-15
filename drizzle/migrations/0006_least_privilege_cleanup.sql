-- Least-privilege cleanup. Idempotent: every statement can be re-run with the same result.

-- 1. Signed-out visitors need no table or sequence rights: the sign-in page uses
--    the auth service and a server function only.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, PUBLIC;

-- Signed-in owners keep row access under RLS; rights that bypass or are unrelated
-- to row access are removed.
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM authenticated;
-- Audit rows are written only by the server role and an owner-run trigger.
REVOKE ALL ON SEQUENCE public.media_pr_audit_id_seq FROM authenticated;

-- 2. Elevated functions: empty search_path, fully qualified objects.
CREATE OR REPLACE FUNCTION public.audit_business_email_configuration()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = NEW.workspace_id AND w.owner_id = auth.uid()) THEN RAISE EXCEPTION 'Authenticated owner required'; END IF;
 IF TG_TABLE_NAME = 'email_businesses' THEN
  INSERT INTO public.business_email_audit(workspace_id,business_id,actor_id,action) VALUES(NEW.workspace_id,NEW.id,auth.uid(),'business_created');
 ELSE
  INSERT INTO public.business_email_audit(workspace_id,business_id,connection_id,actor_id,action) VALUES(NEW.workspace_id,NEW.business_id,NEW.id,auth.uid(),'configuration_saved');
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF COALESCE(NEW.raw_user_meta_data->>'provisioned_by', '') <> 'owner'
     AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id <> NEW.id) THEN
    RAISE EXCEPTION 'Signups are closed. This workspace is invite-only.'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.profiles (id, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', pg_catalog.split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_workspace()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.workspaces (owner_id, name)
  VALUES (NEW.id, 'Founder HQ')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.provision_user_workspace(user_id uuid, workspace_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  ws_id uuid;
BEGIN
  UPDATE public.workspaces w
     SET name = workspace_name, updated_at = pg_catalog.now()
   WHERE w.owner_id = provision_user_workspace.user_id
  RETURNING w.id INTO ws_id;

  RETURN ws_id;
END;
$function$;

-- Trigger functions run from their trigger without any caller execute right.
REVOKE ALL ON FUNCTION public.audit_business_email_configuration() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.handle_new_workspace() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.audit_media_pr_record() FROM PUBLIC, anon, authenticated, service_role;
-- Server-only provisioning helper.
REVOKE ALL ON FUNCTION public.provision_user_workspace(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provision_user_workspace(uuid, text) TO service_role;

-- 3. RLS: evaluate the caller once per statement instead of once per row.
--    Conditions are otherwise identical.
ALTER POLICY profiles_own ON public.profiles
  USING ((SELECT auth.uid()) = id) WITH CHECK ((SELECT auth.uid()) = id);
ALTER POLICY workspaces_own ON public.workspaces
  USING ((SELECT auth.uid()) = owner_id) WITH CHECK ((SELECT auth.uid()) = owner_id);
ALTER POLICY email_businesses_owner ON public.email_businesses
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = email_businesses.workspace_id AND w.owner_id = (SELECT auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = email_businesses.workspace_id AND w.owner_id = (SELECT auth.uid())));
ALTER POLICY business_email_connections_owner ON public.business_email_connections
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = business_email_connections.workspace_id AND w.owner_id = (SELECT auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = business_email_connections.workspace_id AND w.owner_id = (SELECT auth.uid())));
ALTER POLICY business_email_audit_owner_read ON public.business_email_audit
  USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = business_email_audit.workspace_id AND w.owner_id = (SELECT auth.uid())));

ALTER POLICY dreaming_reports_workspace ON public.dreaming_reports
  USING (workspace_id = (SELECT public.my_workspace_id())) WITH CHECK (workspace_id = (SELECT public.my_workspace_id()));
ALTER POLICY leads_workspace ON public.leads
  USING (workspace_id = (SELECT public.my_workspace_id())) WITH CHECK (workspace_id = (SELECT public.my_workspace_id()));
ALTER POLICY legacy_allocations_workspace ON public.legacy_allocations
  USING (workspace_id = (SELECT public.my_workspace_id())) WITH CHECK (workspace_id = (SELECT public.my_workspace_id()));
ALTER POLICY legacy_fund_workspace ON public.legacy_fund
  USING (workspace_id = (SELECT public.my_workspace_id())) WITH CHECK (workspace_id = (SELECT public.my_workspace_id()));
ALTER POLICY offer_tiers_workspace ON public.offer_tiers
  USING (workspace_id = (SELECT public.my_workspace_id())) WITH CHECK (workspace_id = (SELECT public.my_workspace_id()));
ALTER POLICY partners_workspace ON public.partners
  USING (workspace_id = (SELECT public.my_workspace_id())) WITH CHECK (workspace_id = (SELECT public.my_workspace_id()));
ALTER POLICY revenue_events_workspace ON public.revenue_events
  USING (workspace_id = (SELECT public.my_workspace_id())) WITH CHECK (workspace_id = (SELECT public.my_workspace_id()));
ALTER POLICY revenue_lanes_workspace ON public.revenue_lanes
  USING (workspace_id = (SELECT public.my_workspace_id())) WITH CHECK (workspace_id = (SELECT public.my_workspace_id()));
ALTER POLICY revenue_snapshots_workspace ON public.revenue_snapshots
  USING (workspace_id = (SELECT public.my_workspace_id())) WITH CHECK (workspace_id = (SELECT public.my_workspace_id()));

-- 4. Cover the three foreign keys that had no index.
CREATE INDEX IF NOT EXISTS business_email_audit_connection_id_idx ON public.business_email_audit (connection_id);
CREATE INDEX IF NOT EXISTS business_email_audit_workspace_business_idx ON public.business_email_audit (workspace_id, business_id);
CREATE INDEX IF NOT EXISTS media_pr_audit_record_id_idx ON public.media_pr_audit (record_id);