-- Security hardening for the four database linter findings. Idempotent.

-- 1. my_workspace_id(): no elevated rights needed. Each owner can already read their own
--    workspace row, so the helper runs as the caller with an empty search_path.
CREATE OR REPLACE FUNCTION public.my_workspace_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT w.id FROM public.workspaces w WHERE w.owner_id = (SELECT auth.uid()) ORDER BY w.created_at LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.my_workspace_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_workspace_id() TO authenticated, service_role;

-- 2. signup_allowed(): must read auth.users, so it stays SECURITY DEFINER, but only the server may call it.
CREATE OR REPLACE FUNCTION public.signup_allowed()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT NOT EXISTS (SELECT 1 FROM auth.users);
$$;
REVOKE ALL ON FUNCTION public.signup_allowed() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.signup_allowed() TO service_role;

-- 3. media_pr_reviews: owner may read their own workspace's reviews. Writes stay server-only.
ALTER TABLE public.media_pr_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.media_pr_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.media_pr_reviews TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.media_pr_reviews TO service_role;
DROP POLICY IF EXISTS media_pr_reviews_owner_read ON public.media_pr_reviews;
CREATE POLICY media_pr_reviews_owner_read ON public.media_pr_reviews
  FOR SELECT TO authenticated
  USING (workspace_id = (SELECT private.current_workspace_id()));