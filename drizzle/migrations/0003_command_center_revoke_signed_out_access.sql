REVOKE ALL ON public.business_projects, public.command_items, public.roadblocks, public.command_templates FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_projects, public.command_items, public.roadblocks, public.command_templates TO authenticated;
GRANT ALL ON public.business_projects, public.command_items, public.roadblocks, public.command_templates TO service_role;