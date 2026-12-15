import { useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  FolderKanban,
  Plus,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Section } from "@/components/dashboard/section";
import { StatCard } from "@/components/dashboard/stat-card";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/hooks/useWorkspace";
import {
  useCommandCenter,
  type BusinessProject,
  type CommandItem,
  type CommandRecordKind,
  type CommandTemplate,
  type ReleaseGate,
  type Roadblock,
} from "@/hooks/useCommandCenter";
import {
  ITEM_STATUSES,
  OPERATING_RULES,
  PRIORITY_LABELS,
  buildDailyExecution,
  compareProjects,
  filterByProject,
  formatCents,
  hasEvidence,
  isOverdue,
  label,
  requiresEvidence,
  safeHttpUrl,
  summarize,
  templateChecklist,
  templateToItemDraft,
  uniqueProjectSlug,
  weightedValueCents,
  type HealthLevel,
  type Ranked,
} from "@/lib/command-center";
import {
  applyGateHealth,
  buildGateAttention,
  countGates,
  gatesBlockingItem,
  validateGate,
} from "@/lib/release-gates";
import { cn } from "@/lib/utils";
import { EditButton, Empty, Fact, OutLink, RankedRow } from "./parts";
import { GateAttentionList, ReleaseGatesView } from "./release-gates";
import {
  RecordDialog,
  fromFormValues,
  selectClass,
  toFormValues,
  type FieldDef,
  type FormValues,
} from "./record-dialog";
import {
  gateDefaults,
  gateFields,
  itemDefaults,
  itemFields,
  projectDefaults,
  projectFields,
  roadblockDefaults,
  roadblockFields,
} from "./fields";

type DialogState = {
  kind: CommandRecordKind;
  record?: BusinessProject | CommandItem | Roadblock | ReleaseGate;
  draft?: FormValues;
  notice?: string;
};

const HEALTH: Record<
  HealthLevel,
  { text: string; tone: "default" | "accent" | "warning" | "destructive" }
> = {
  no_data: { text: "No work recorded", tone: "default" },
  on_track: { text: "On track", tone: "accent" },
  needs_attention: { text: "Needs attention", tone: "warning" },
  at_risk: { text: "At risk", tone: "destructive" },
};
const GATE_BLOCKED_MESSAGE =
  "A linked release gate is not cleared. Open Release Gates and clear it (approved and current, or waived) before marking this verified live or revenue producing.";
const DIALOG_COPY: Record<CommandRecordKind, { name: string; description: string }> = {
  project: {
    name: "project",
    description: "A business or client with its own context, owner and revenue.",
  },
  item: {
    name: "command record",
    description: "An offer, prospect, campaign, follow-up or other unit of work.",
  },
  roadblock: {
    name: "roadblock",
    description: "Something stopping work, with its permanent fix and who must decide.",
  },
  gate: {
    name: "release gate",
    description:
      "A legal, compliance or policy check that must be cleared before linked work is verified live. AI prepares; the required authority decides.",
  },
};
const SEVERITY_BADGE: Record<string, string> = {
  critical: "border-destructive/40 bg-destructive/10 text-destructive",
  high: "border-warning/50 bg-warning/15 text-foreground",
  medium: "border-border bg-muted text-foreground",
  low: "border-border bg-background text-muted-foreground",
};

export function CommandCenter() {
  const { user } = useAuth();
  const workspace = useWorkspace();
  const { query, save, addStandardTemplates } = useCommandCenter(workspace.data?.id, user?.id);
  const [projectFilter, setProjectFilter] = useState("all");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [gateNotice, setGateNotice] = useState<string | null>(null);
  const today = new Date().toLocaleDateString("en-CA");

  const projects = query.data?.projects ?? [];
  const projectId = projects.some((p) => p.id === projectFilter) ? projectFilter : null;
  const view = useMemo(() => {
    const data = query.data ?? {
      projects: [],
      items: [],
      roadblocks: [],
      templates: [],
      gates: [],
    };
    const scopedProjects = projectId
      ? data.projects.filter((p) => p.id === projectId)
      : data.projects;
    const items = filterByProject(data.items, projectId);
    const roadblocks = filterByProject(data.roadblocks, projectId);
    const gates = filterByProject(data.gates, projectId);
    const summary = summarize(scopedProjects, items, roadblocks, today);
    const gateCounts = countGates(gates, today);
    return {
      items,
      roadblocks,
      gates,
      gateCounts,
      gateAttention: buildGateAttention(gates, today),
      healthLevel: applyGateHealth(summary.health.level, gateCounts),
      summary,
      daily: buildDailyExecution(items, roadblocks, today),
      comparison: compareProjects(data.projects, data.items, data.roadblocks),
    };
  }, [query.data, projectId, today]);

  const projectName = (id: string | null) =>
    id ? (projects.find((p) => p.id === id)?.name ?? "Project") : "No project";
  const open = (kind: CommandRecordKind, extra: Omit<DialogState, "kind"> = {}) =>
    setDialog({ kind, ...extra });
  const newDraft = (): FormValues => (projectId ? { project_id: projectId } : {});

  const allGates = query.data?.gates ?? [];
  const allItems = query.data?.items ?? [];
  const fieldsFor = (kind: CommandRecordKind): FieldDef[] =>
    kind === "project"
      ? projectFields
      : kind === "item"
        ? itemFields(projects)
        : kind === "roadblock"
          ? roadblockFields(projects)
          : gateFields(projects, allItems);
  const defaultsFor = (kind: CommandRecordKind): FormValues =>
    kind === "project"
      ? projectDefaults
      : kind === "item"
        ? itemDefaults
        : kind === "roadblock"
          ? roadblockDefaults
          : gateDefaults;

  function changeStatus(item: CommandItem, status: string) {
    setGateNotice(null);
    if (requiresEvidence(status) && gatesBlockingItem(item.id, allGates, today).length > 0) {
      setGateNotice(`${item.title}: ${GATE_BLOCKED_MESSAGE}`);
      return;
    }
    if (requiresEvidence(status) && !hasEvidence(item.verification_note)) {
      open("item", {
        record: { ...item, status },
        notice:
          "Add verification evidence before this can be marked verified live or revenue producing.",
      });
      return;
    }
    if (status === "blocked" && !item.blocked_reason?.trim()) {
      open("item", { record: { ...item, status }, notice: "Record what is blocking this work." });
      return;
    }
    save.mutate({ kind: "item", id: item.id, values: { status } });
  }

  async function submit(state: DialogState, values: FormValues): Promise<string | null> {
    const parsed = fromFormValues(fieldsFor(state.kind), values);
    if (!parsed.ok) return parsed.error;
    const data = parsed.data;
    if ("priority" in data) data["priority"] = Number(data["priority"]) || 3;
    if (state.kind === "project" && !state.record) {
      data["slug"] = uniqueProjectSlug(
        String(data["name"]),
        projects.map((p) => p.slug),
      );
    }
    if (state.kind === "gate") {
      const problem = validateGate(data as Parameters<typeof validateGate>[0]);
      if (problem) return problem;
    }
    if (state.kind === "item") {
      const stored = state.record ? allItems.find((i) => i.id === state.record?.id) : undefined;
      if (
        stored &&
        requiresEvidence(String(data["status"])) &&
        stored.status !== data["status"] &&
        gatesBlockingItem(stored.id, allGates, today).length > 0
      ) {
        return GATE_BLOCKED_MESSAGE;
      }
      if (Number(data["probability_pct"]) > 100) return "Probability must be between 0 and 100.";
      if (requiresEvidence(String(data["status"]))) {
        if (!hasEvidence(data["verification_note"] as string | null)) {
          return "Verification evidence is required before marking work verified live or revenue producing.";
        }
        const previous = state.record as CommandItem | undefined;
        data["verified_at"] = previous?.verified_at ?? new Date().toISOString();
      }
    }
    try {
      await save.mutateAsync({
        kind: state.kind,
        ...(state.record ? { id: state.record.id } : {}),
        values: data,
      });
      setDialog(null);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "This could not be saved right now.";
    }
  }

  const loading = workspace.isPending || (Boolean(workspace.data) && query.isPending);
  const failed = workspace.isError || query.isError;

  return (
    <main className="space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="space-y-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {workspace.data?.name ?? "Workspace"}
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            MyUSA AI 1st OS Revenue Command Center
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            One place for priorities, revenue, roadblocks and proof across every business. Contacts
            and conversations stay in uGotLeads.
          </p>
        </div>
        <ul className="grid gap-x-6 gap-y-1 rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground sm:grid-cols-2 xl:grid-cols-3">
          {OPERATING_RULES.map((rule) => {
            const [name, detail] = rule.split(": ");
            return (
              <li key={rule}>
                <span className="font-medium text-foreground">{name}.</span>{" "}
                {detail ? detail.charAt(0).toUpperCase() + detail.slice(1) : ""}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-64">
          <Label htmlFor="cc-project-filter">Project</Label>
          <select
            id="cc-project-filter"
            className={cn(selectClass, "mt-1.5")}
            value={projectId ?? "all"}
            onChange={(e) => setProjectFilter(e.target.value)}
            disabled={loading || failed}
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button
            size="sm"
            variant="outline"
            disabled={loading || failed}
            onClick={() => open("project")}
          >
            <Plus className="mr-1.5 h-4 w-4" /> Project
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={loading || failed}
            onClick={() => open("roadblock", { draft: newDraft() })}
          >
            <Plus className="mr-1.5 h-4 w-4" /> Roadblock
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={loading || failed}
            onClick={() => open("gate", { draft: newDraft() })}
          >
            <Plus className="mr-1.5 h-4 w-4" /> Release gate
          </Button>
          <Button
            size="sm"
            disabled={loading || failed}
            onClick={() => open("item", { draft: newDraft() })}
          >
            <Plus className="mr-1.5 h-4 w-4" /> Command record
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading Command Center">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-24 w-full" />
            ))}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      ) : failed ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-5"
        >
          <p className="text-sm text-destructive">The Command Center is unavailable right now.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void (workspace.isError ? workspace.refetch() : query.refetch())}
          >
            <RefreshCw className="mr-2 h-4 w-4" /> Retry
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Recurring revenue"
              value={`${formatCents(view.summary.recurringCents)}/mo`}
              hint={
                projects.length ? "Current MRR recorded on projects" : "Add a project to record MRR"
              }
            />
            <StatCard
              label="One-time revenue"
              value={formatCents(view.summary.oneTimeCents)}
              hint="Recorded on projects"
            />
            <StatCard
              label="Weighted pipeline"
              value={formatCents(view.summary.weightedPipelineCents)}
              hint="Revenue potential × probability on open work"
            />
            <StatCard
              label="Operating health"
              value={HEALTH[view.healthLevel].text}
              tone={HEALTH[view.healthLevel].tone}
              hint={`${view.summary.health.overdue} overdue · ${view.summary.health.blocked} blocked · ${view.summary.health.openRoadblocks} open roadblocks · ${
                view.gateCounts.expired +
                view.gateCounts.rejected +
                view.gateCounts.authorityRequired +
                view.gateCounts.assessing +
                view.gateCounts.upcomingReview
              } release gates need action`}
            />
          </div>
          {gateNotice && (
            <p
              role="alert"
              className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground"
            >
              {gateNotice}
            </p>
          )}
          {save.isError && !dialog && (
            <p role="alert" className="text-sm text-destructive">
              {save.error.message}
            </p>
          )}

          <Tabs defaultValue="daily">
            <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <TabsList>
                <TabsTrigger value="daily">Daily Execution</TabsTrigger>
                <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
                <TabsTrigger value="projects">Projects</TabsTrigger>
                <TabsTrigger value="roadblocks">Roadblocks</TabsTrigger>
                <TabsTrigger value="gates">Release Gates</TabsTrigger>
                <TabsTrigger value="templates">Templates</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="daily" className="mt-4 grid gap-4 xl:grid-cols-2">
              <DailyList
                title="Overdue"
                description="Open work past its due date, highest priority first."
                icon={<CalendarClock className="h-4 w-4" />}
                rows={view.daily.overdue}
                empty="Nothing is overdue."
                meta={(i) => `Due ${i.due_date} · ${projectName(i.project_id)}`}
                onOpen={(record) => open("item", { record })}
              />
              <DailyList
                title="Blocked work"
                description="Work that cannot move until a blocker is cleared."
                icon={<AlertTriangle className="h-4 w-4" />}
                rows={view.daily.blocked}
                empty="No blocked work."
                meta={(i) =>
                  `${PRIORITY_LABELS[i.priority] ?? "Priority"} · ${projectName(i.project_id)}`
                }
                onOpen={(record) => open("item", { record })}
              />
              <Section
                title="Unresolved roadblocks"
                description="Most severe first. Each one needs a permanent fix."
                action={<ShieldAlert className="h-4 w-4 text-muted-foreground" />}
              >
                {view.daily.roadblocks.length === 0 ? (
                  <Empty>No unresolved roadblocks.</Empty>
                ) : (
                  <ul className="divide-y divide-border">
                    {view.daily.roadblocks.map(({ row, recommendation }) => (
                      <RankedRow
                        key={row.id}
                        title={row.title}
                        meta={`${label(row.severity)} · ${label(row.category)} · ${projectName(row.project_id)}`}
                        recommendation={recommendation}
                        onOpen={() => open("roadblock", { record: row })}
                      />
                    ))}
                  </ul>
                )}
              </Section>
              <GateAttentionList
                rows={view.gateAttention}
                projectName={projectName}
                onOpen={(record) => open("gate", { record })}
              />
              <DailyList
                title="AI-ready work"
                description="Approved or ready, with an AI agent assigned and no approval pending."
                icon={<Bot className="h-4 w-4" />}
                rows={view.daily.aiReady}
                empty="No work is ready for an AI agent. Assign an agent and move work to Ready."
                meta={(i) => `${i.ai_agent} · ${projectName(i.project_id)}`}
                onOpen={(record) => open("item", { record })}
              />
              <DailyList
                className="xl:col-span-2"
                title="Highest weighted revenue moves"
                description="Open, unblocked work ranked by revenue potential × probability."
                icon={<TrendingUp className="h-4 w-4" />}
                rows={view.daily.revenueMoves}
                empty="No revenue moves yet. Add revenue potential and probability to a command record."
                meta={(i) =>
                  `${formatCents(weightedValueCents(i))} weighted · ${i.probability_pct}% · ${projectName(i.project_id)}`
                }
                onOpen={(record) => open("item", { record })}
              />
            </TabsContent>

            <TabsContent value="pipeline" className="mt-4">
              <Section
                title="Pipeline"
                description="Every command record. Change the lifecycle status in place or open a record to edit it."
              >
                {view.items.length === 0 ? (
                  <Empty>
                    No command records yet. Add one, or start from a template in the Templates tab.
                  </Empty>
                ) : (
                  <ul className="divide-y divide-border">
                    {view.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
                      >
                        <div className="min-w-0 flex-1 basis-64">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-foreground">{item.title}</span>
                            <Badge variant="outline">{label(item.item_type)}</Badge>
                            {isOverdue(item, today) && (
                              <Badge variant="outline" className={SEVERITY_BADGE["critical"]}>
                                Overdue
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {PRIORITY_LABELS[item.priority] ?? "Priority"} ·{" "}
                            {projectName(item.project_id)}
                            {item.due_date ? ` · Due ${item.due_date}` : ""} ·{" "}
                            {formatCents(weightedValueCents(item))} weighted ·{" "}
                            {label(item.delivery_mode)}
                          </p>
                          {item.next_action && (
                            <p className="mt-0.5 text-xs text-foreground">
                              Next: {item.next_action}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="sr-only" htmlFor={`status-${item.id}`}>
                            Lifecycle status for {item.title}
                          </label>
                          <select
                            id={`status-${item.id}`}
                            className={cn(selectClass, "w-44")}
                            value={item.status}
                            disabled={save.isPending}
                            onChange={(e) => changeStatus(item, e.target.value)}
                          >
                            {ITEM_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {label(s)}
                              </option>
                            ))}
                          </select>
                          <EditButton
                            name={item.title}
                            onClick={() => open("item", { record: item })}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </TabsContent>

            <TabsContent value="projects" className="mt-4">
              {view.comparison.length === 0 ? (
                <Section title="Projects" description="Each business keeps its own context.">
                  <Empty>
                    No projects yet. Add your first business project to compare priorities.
                  </Empty>
                </Section>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {view.comparison.map((row) => {
                    const p = row.project;
                    const site = safeHttpUrl(p.website_url);
                    return (
                      <article
                        key={p.id}
                        className="rounded-xl border border-border bg-card p-5 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                              <span
                                aria-hidden
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ background: `var(--${p.color ?? "chart-1"})` }}
                              />
                              <span className="truncate">{p.name}</span>
                            </h3>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {PRIORITY_LABELS[p.priority] ?? "Priority"} · {label(p.project_type)}{" "}
                              · {label(p.status)}
                            </p>
                          </div>
                          <EditButton
                            name={p.name}
                            onClick={() => open("project", { record: p })}
                          />
                        </div>
                        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                          <Metric term="Active work" value={String(row.activeWork)} />
                          <Metric
                            term="Blocked work"
                            value={String(row.blockedWork)}
                            warn={row.blockedWork > 0}
                          />
                          <Metric term="MRR" value={formatCents(row.mrrCents)} />
                          <Metric
                            term="Weighted pipeline"
                            value={formatCents(row.weightedPipelineCents)}
                          />
                        </dl>
                        <p className="mt-3 text-xs text-muted-foreground">
                          Owner: {p.human_owner || "Unassigned"} · AI agent:{" "}
                          {p.primary_ai_agent || "Unassigned"}
                          {row.openRoadblocks > 0 ? ` · ${row.openRoadblocks} open roadblocks` : ""}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setProjectFilter(p.id)}
                          >
                            <FolderKanban className="mr-1.5 h-4 w-4" /> Focus
                          </Button>
                          {site && <OutLink href={site}>Website</OutLink>}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            <TabsContent value="roadblocks" className="mt-4 space-y-4">
              {view.roadblocks.length === 0 ? (
                <Section
                  title="Roadblocks"
                  description="Fix the cause once, then prevent it from coming back."
                >
                  <Empty>No roadblocks recorded.</Empty>
                </Section>
              ) : (
                view.roadblocks.map((r) => {
                  const evidence = safeHttpUrl(r.evidence_url);
                  return (
                    <article
                      key={r.id}
                      className="rounded-xl border border-border bg-card p-5 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-foreground">{r.title}</h3>
                            <Badge variant="outline" className={SEVERITY_BADGE[r.severity]}>
                              {label(r.severity)}
                            </Badge>
                            <Badge variant="outline">{label(r.status)}</Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {label(r.category)} · {projectName(r.project_id)}
                            {r.target_date ? ` · Target ${r.target_date}` : ""} · Owner:{" "}
                            {r.human_owner || "Unassigned"}
                          </p>
                          {r.impact && (
                            <p className="mt-2 text-sm text-foreground">Impact: {r.impact}</p>
                          )}
                        </div>
                        <EditButton
                          name={r.title}
                          onClick={() => open("roadblock", { record: r })}
                        />
                      </div>
                      <dl className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                        <Fact term="Permanent Fix" value={r.permanent_fix} />
                        <Fact term="Recurrence Prevention" value={r.recurrence_prevention} />
                        <Fact term="Required Authority" value={r.authority_required} />
                        <Fact term="Next Action" value={r.next_action} />
                        <Fact term="Evidence" value={r.evidence_note}>
                          {evidence && <OutLink href={evidence}>Open evidence</OutLink>}
                        </Fact>
                      </dl>
                    </article>
                  );
                })
              )}
            </TabsContent>

            <TabsContent value="gates" className="mt-4">
              <ReleaseGatesView
                gates={view.gates}
                today={today}
                projectName={projectName}
                itemTitle={(id) => allItems.find((i) => i.id === id)?.title ?? null}
                onAdd={(draft) => open("gate", { draft: { ...newDraft(), ...draft } })}
                onEdit={(record) => open("gate", { record })}
              />
            </TabsContent>

            <TabsContent value="templates" className="mt-4">
              <TemplatesView
                templates={query.data?.templates ?? []}
                adding={addStandardTemplates.isPending}
                error={addStandardTemplates.isError}
                onAddStandard={() => addStandardTemplates.mutate()}
                onUse={(t) =>
                  open("item", {
                    draft: { ...newDraft(), ...templateToItemDraft(t) },
                    notice: `Started from the ${t.name} template. Finish the title and adjust anything before saving.`,
                  })
                }
              />
            </TabsContent>
          </Tabs>
        </>
      )}

      {dialog && (
        <RecordDialog
          key={`${dialog.kind}:${dialog.record?.id ?? "new"}`}
          title={`${dialog.record ? "Update" : "Add"} ${DIALOG_COPY[dialog.kind].name}`}
          description={DIALOG_COPY[dialog.kind].description}
          {...(dialog.notice ? { notice: dialog.notice } : {})}
          fields={fieldsFor(dialog.kind)}
          initial={toFormValues(
            fieldsFor(dialog.kind),
            (dialog.record as Record<string, unknown> | undefined) ?? null,
            { ...defaultsFor(dialog.kind), ...dialog.draft },
          )}
          saving={save.isPending}
          onClose={() => setDialog(null)}
          onSubmit={(values) => submit(dialog, values)}
        />
      )}
    </main>
  );
}

function Metric({ term, value, warn }: { term: string; value: string; warn?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className={cn("text-base font-semibold", warn ? "text-destructive" : "text-foreground")}>
        {value}
      </dd>
    </div>
  );
}

function DailyList({
  title,
  description,
  icon,
  rows,
  empty,
  meta,
  onOpen,
  className,
}: {
  title: string;
  description: string;
  icon: ReactNode;
  rows: Ranked<CommandItem>[];
  empty: string;
  meta: (item: CommandItem) => string;
  onOpen: (item: CommandItem) => void;
  className?: string;
}) {
  return (
    <Section
      title={title}
      description={description}
      action={<span className="text-muted-foreground">{icon}</span>}
      {...(className ? { className } : {})}
    >
      {rows.length === 0 ? (
        <Empty>{empty}</Empty>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map(({ row, recommendation }) => (
            <RankedRow
              key={row.id}
              title={row.title}
              meta={meta(row)}
              recommendation={recommendation}
              onOpen={() => onOpen(row)}
            />
          ))}
        </ul>
      )}
    </Section>
  );
}

function TemplatesView({
  templates,
  adding,
  error,
  onAddStandard,
  onUse,
}: {
  templates: CommandTemplate[];
  adding: boolean;
  error: boolean;
  onAddStandard: () => void;
  onUse: (template: CommandTemplate) => void;
}) {
  if (templates.length === 0) {
    return (
      <Section title="Templates" description="Repeatable launches with a checklist.">
        <div className="flex flex-col items-center gap-3 py-6">
          <p className="text-sm text-muted-foreground">
            No templates yet. Add Offer Launch, Campaign Launch, Partner Launch, Outreach Sequence
            and Client Delivery.
          </p>
          <Button size="sm" onClick={onAddStandard} disabled={adding}>
            {adding ? "Adding…" : "Add standard templates"}
          </Button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              Templates could not be added right now.
            </p>
          )}
        </div>
      </Section>
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {templates.map((t) => (
        <article
          key={t.id}
          className="flex flex-col rounded-xl border border-border bg-card p-5 shadow-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">{t.name}</h3>
            <Badge variant="outline">{label(t.template_type)}</Badge>
          </div>
          {t.description && <p className="mt-1 text-xs text-muted-foreground">{t.description}</p>}
          <ol className="mt-3 flex-1 list-decimal space-y-1 pl-5 text-sm text-foreground">
            {templateChecklist(t).map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <Button size="sm" className="mt-4 self-start" onClick={() => onUse(t)}>
            Use Template
          </Button>
        </article>
      ))}
    </div>
  );
}
