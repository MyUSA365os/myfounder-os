import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import { STANDARD_TEMPLATES } from "@/lib/command-center";

export type BusinessProject = Tables<"business_projects">;
export type CommandItem = Tables<"command_items">;
export type Roadblock = Tables<"roadblocks">;
export type CommandTemplate = Tables<"command_templates">;
export type CommandRecordKind = "project" | "item" | "roadblock";

const TABLES = {
  project: "business_projects",
  item: "command_items",
  roadblock: "roadblocks",
} as const;

function fail(error: { message: string; code?: string }): never {
  if (error.code === "23505") throw new Error("That name is already in use in this workspace.");
  if (error.code === "23514" || error.message.includes("Evidence is required")) {
    throw new Error(
      "This could not be saved. Check that evidence is recorded before marking work verified live or revenue producing.",
    );
  }
  throw new Error("This could not be saved right now. Please try again.");
}

/**
 * Loads and edits the Command Center for the signed-in owner's workspace.
 * Database row-level rules scope every read and write to that workspace;
 * the query key carries user and workspace so cached rows never cross sessions.
 */
export function useCommandCenter(workspaceId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = ["command-center", userId, workspaceId];

  const query = useQuery({
    queryKey,
    enabled: Boolean(workspaceId && userId),
    queryFn: async () => {
      const [projects, items, roadblocks, templates] = await Promise.all([
        supabase
          .from("business_projects")
          .select("*")
          .eq("workspace_id", workspaceId!)
          .order("priority")
          .order("sort_order")
          .order("name")
          .limit(200),
        supabase
          .from("command_items")
          .select("*")
          .eq("workspace_id", workspaceId!)
          .order("priority")
          .order("revenue_potential_cents", { ascending: false })
          .limit(1000),
        supabase
          .from("roadblocks")
          .select("*")
          .eq("workspace_id", workspaceId!)
          .order("created_at", { ascending: false })
          .limit(500),
        supabase
          .from("command_templates")
          .select("*")
          .eq("workspace_id", workspaceId!)
          .order("name")
          .limit(100),
      ]);
      const error = projects.error ?? items.error ?? roadblocks.error ?? templates.error;
      if (error) throw new Error("Command Center data is unavailable.");
      return {
        projects: projects.data ?? [],
        items: items.data ?? [],
        roadblocks: roadblocks.data ?? [],
        templates: templates.data ?? [],
      };
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const save = useMutation({
    mutationFn: async (input: {
      kind: CommandRecordKind;
      id?: string;
      values: Record<string, unknown>;
    }) => {
      if (!workspaceId) throw new Error("No workspace is available.");
      const table = TABLES[input.kind];
      if (input.id) {
        const { error } = await supabase
          .from(table)
          .update(input.values as never)
          .eq("id", input.id)
          .eq("workspace_id", workspaceId);
        if (error) fail(error);
      } else {
        const { error } = await supabase
          .from(table)
          .insert({ ...input.values, workspace_id: workspaceId } as never);
        if (error) fail(error);
      }
    },
    onSuccess: refresh,
  });

  const addStandardTemplates = useMutation({
    mutationFn: async () => {
      if (!workspaceId) throw new Error("No workspace is available.");
      const rows = STANDARD_TEMPLATES.map((t) => ({
        ...t,
        workspace_id: workspaceId,
      })) as TablesInsert<"command_templates">[];
      const { error } = await supabase
        .from("command_templates")
        .upsert(rows, { onConflict: "workspace_id,name", ignoreDuplicates: true });
      if (error) fail(error);
    },
    onSuccess: refresh,
  });

  return { query, save, addStandardTemplates };
}
