import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import { STANDARD_TEMPLATES } from "@/lib/command-center";

export type BusinessProject = Tables<"business_projects">;
export type CommandItem = Tables<"command_items">;
export type Roadblock = Tables<"roadblocks">;
export type CommandTemplate = Tables<"command_templates">;
export type ReleaseGate = Tables<"release_gates">;
export type CommandRecordKind = "project" | "item" | "roadblock" | "gate";

const TABLES = {
  project: "business_projects",
  item: "command_items",
  roadblock: "roadblocks",
  gate: "release_gates",
} as const;

function fail(error: { message: string; code?: string }, kind?: CommandRecordKind): never {
  if (error.code === "23505") throw new Error("That name is already in use in this workspace.");
  if (error.message.includes("release gate is not cleared")) {
    throw new Error(
      "A linked release gate is not cleared. Work cannot be marked verified live or revenue producing until every linked release gate is approved and current, or waived.",
    );
  }
  if (kind === "gate" && error.code === "23514") {
    throw new Error(
      "This gate could not be saved. Approved needs an authority name, evidence note and approval date; waived needs an authority name and evidence note; authority required needs the required authority type.",
    );
  }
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
      const [projects, items, roadblocks, templates, gates] = await Promise.all([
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
        supabase
          .from("release_gates")
          .select("*")
          .eq("workspace_id", workspaceId!)
          .order("created_at", { ascending: false })
          .limit(500),
      ]);
      const error =
        projects.error ?? items.error ?? roadblocks.error ?? templates.error ?? gates.error;
      if (error) throw new Error("Command Center data is unavailable.");
      return {
        projects: projects.data ?? [],
        items: items.data ?? [],
        roadblocks: roadblocks.data ?? [],
        templates: templates.data ?? [],
        gates: gates.data ?? [],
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
        if (error) fail(error, input.kind);
      } else {
        const { error } = await supabase
          .from(table)
          .insert({ ...input.values, workspace_id: workspaceId } as never);
        if (error) fail(error, input.kind);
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
