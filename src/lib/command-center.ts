// Pure rules for the MyUSA AI 1st OS Revenue Command Center.
// No I/O here: everything is derived from rows the signed-in workspace owner can already read.

export const ITEM_TYPES = [
  "offer",
  "prospect",
  "partner",
  "campaign",
  "follow_up",
  "appointment",
  "revenue_goal",
  "incident",
  "next_action",
  "client_delivery",
] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const ITEM_STATUSES = [
  "idea",
  "researched",
  "approved",
  "ready",
  "in_progress",
  "blocked",
  "built",
  "tested",
  "deployed",
  "verified_live",
  "revenue_producing",
  "completed",
  "paused",
  "cancelled",
] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

// Remote-only by rule: there is no in-person option.
export const DELIVERY_MODES = ["async", "virtual", "phone", "webinar"] as const;
export const ROADBLOCK_CATEGORIES = [
  "legal",
  "technical",
  "access",
  "financial",
  "operational",
  "compliance",
  "security",
] as const;
export const SEVERITIES = ["critical", "high", "medium", "low"] as const;
export const ROADBLOCK_STATUSES = [
  "open",
  "in_progress",
  "waiting_on_authority",
  "resolved",
] as const;
export const PROJECT_TYPES = ["owned_business", "client", "partner", "internal"] as const;
export const PROJECT_STATUSES = ["planning", "active", "paused", "archived"] as const;
export const REVENUE_TYPES = ["none", "recurring", "one_time", "mixed"] as const;
export const APPROVAL_STATUSES = ["not_required", "pending", "approved", "rejected"] as const;
export const PRIORITY_LABELS: Record<number, string> = {
  1: "P1 Critical",
  2: "P2 High",
  3: "P3 Medium",
  4: "P4 Low",
};

export const OPERATING_RULES = [
  "AI-first execution: an AI agent does the work wherever it can.",
  "Minimal babysitting: every record carries an owner and a next action.",
  "Separate project context: each business keeps its own records.",
  "No in-person requirements: delivery is async, virtual, phone or webinar.",
  "Verified live only with evidence: no evidence, no verified status.",
] as const;

const EVIDENCE_STATUSES: readonly string[] = ["verified_live", "revenue_producing"];
const CLOSED_STATUSES: readonly string[] = ["completed", "cancelled", "paused"];
const AI_READY_STATUSES: readonly string[] = ["approved", "ready"];
const SEVERITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export type ProjectRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  priority: number;
  sort_order: number;
  current_mrr_cents: number;
  current_one_time_revenue_cents: number;
};
export type ItemRow = {
  id: string;
  project_id: string | null;
  title: string;
  status: string;
  priority: number;
  ai_agent: string | null;
  next_action: string | null;
  due_date: string | null;
  blocked_reason: string | null;
  revenue_potential_cents: number;
  probability_pct: number;
  approval_required: boolean;
  approval_status: string;
  verification_note: string | null;
};
export type RoadblockRow = {
  id: string;
  project_id: string | null;
  title: string;
  severity: string;
  status: string;
  next_action: string | null;
  permanent_fix: string | null;
  authority_required: string | null;
  target_date: string | null;
};

export function label(value: string): string {
  const text = value.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatCents(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

/** Only plain http(s) links without embedded credentials are ever rendered or saved. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function slugifyProjectName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug || "project";
}

/** Slugs are unique per workspace; a repeated name gets -2, -3, and so on. */
export function uniqueProjectSlug(name: string, existingSlugs: readonly string[]): string {
  const base = slugifyProjectName(name);
  const taken = new Set(existingSlugs);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export function requiresEvidence(status: string): boolean {
  return EVIDENCE_STATUSES.includes(status);
}
export function hasEvidence(note: string | null | undefined): boolean {
  return Boolean(note && note.trim().length > 0);
}
export function isOpenItem(item: Pick<ItemRow, "status">): boolean {
  return !CLOSED_STATUSES.includes(item.status);
}
/** Pipeline = open work that is not yet producing revenue. */
export function isPipelineItem(item: Pick<ItemRow, "status">): boolean {
  return isOpenItem(item) && item.status !== "revenue_producing";
}
export function weightedValueCents(
  item: Pick<ItemRow, "revenue_potential_cents" | "probability_pct">,
): number {
  return Math.round((item.revenue_potential_cents * item.probability_pct) / 100);
}
export function isOverdue(item: Pick<ItemRow, "status" | "due_date">, today: string): boolean {
  return isOpenItem(item) && item.due_date !== null && item.due_date < today;
}
export function isAiReady(item: ItemRow): boolean {
  if (!AI_READY_STATUSES.includes(item.status)) return false;
  if (!item.ai_agent || !item.ai_agent.trim()) return false;
  if (item.approval_required) return item.approval_status === "approved";
  return item.approval_status !== "pending" && item.approval_status !== "rejected";
}

export function filterByProject<T extends { project_id: string | null }>(
  rows: readonly T[],
  projectId: string | null,
): T[] {
  return projectId ? rows.filter((r) => r.project_id === projectId) : [...rows];
}

export type HealthLevel = "no_data" | "on_track" | "needs_attention" | "at_risk";
export type CommandSummary = {
  recurringCents: number;
  oneTimeCents: number;
  weightedPipelineCents: number;
  health: {
    level: HealthLevel;
    overdue: number;
    blocked: number;
    openRoadblocks: number;
    criticalRoadblocks: number;
  };
};

/** Revenue totals come from what projects report today; archived projects are left out. */
export function summarize(
  projects: readonly ProjectRow[],
  items: readonly ItemRow[],
  roadblocks: readonly RoadblockRow[],
  today: string,
): CommandSummary {
  const live = projects.filter((p) => p.status !== "archived");
  const open = roadblocks.filter((r) => r.status !== "resolved");
  const overdue = items.filter((i) => isOverdue(i, today)).length;
  const blocked = items.filter((i) => i.status === "blocked").length;
  const criticalRoadblocks = open.filter((r) => r.severity === "critical").length;
  let level: HealthLevel = "on_track";
  if (items.length === 0 && roadblocks.length === 0) level = "no_data";
  else if (criticalRoadblocks > 0 || overdue >= 3) level = "at_risk";
  else if (overdue > 0 || blocked > 0 || open.length > 0) level = "needs_attention";
  return {
    recurringCents: live.reduce((sum, p) => sum + p.current_mrr_cents, 0),
    oneTimeCents: live.reduce((sum, p) => sum + p.current_one_time_revenue_cents, 0),
    weightedPipelineCents: items
      .filter(isPipelineItem)
      .reduce((sum, i) => sum + weightedValueCents(i), 0),
    health: { level, overdue, blocked, openRoadblocks: open.length, criticalRoadblocks },
  };
}

export function recommendedItemAction(item: ItemRow, today: string): string {
  if (item.status === "blocked") {
    return item.blocked_reason?.trim()
      ? `Clear the blocker: ${item.blocked_reason.trim()}`
      : "Record what is blocking this, then log a roadblock with a permanent fix.";
  }
  if (item.approval_required && item.approval_status === "pending") {
    return "Owner approval is needed before this moves.";
  }
  if (item.next_action?.trim()) return item.next_action.trim();
  if (isOverdue(item, today)) return "Set a new due date and a next action.";
  if (isAiReady(item)) return `Hand to ${item.ai_agent?.trim()} to start.`;
  return "Set a next action and an owner.";
}

export function recommendedRoadblockAction(roadblock: RoadblockRow): string {
  if (roadblock.next_action?.trim()) return roadblock.next_action.trim();
  if (roadblock.status === "waiting_on_authority" && roadblock.authority_required?.trim()) {
    return `Get a decision from ${roadblock.authority_required.trim()}.`;
  }
  if (!roadblock.permanent_fix?.trim()) return "Define the permanent fix.";
  return "Set a next action and a target date.";
}

export type Ranked<T> = { row: T; recommendation: string };
export type DailyExecution = {
  overdue: Ranked<ItemRow>[];
  blocked: Ranked<ItemRow>[];
  roadblocks: Ranked<RoadblockRow>[];
  aiReady: Ranked<ItemRow>[];
  revenueMoves: Ranked<ItemRow>[];
};

const byPriorityThenValue = (a: ItemRow, b: ItemRow) =>
  a.priority - b.priority ||
  weightedValueCents(b) - weightedValueCents(a) ||
  a.title.localeCompare(b.title);

export function buildDailyExecution<I extends ItemRow, R extends RoadblockRow>(
  items: readonly I[],
  roadblocks: readonly R[],
  today: string,
  limit = 5,
): {
  overdue: Ranked<I>[];
  blocked: Ranked<I>[];
  roadblocks: Ranked<R>[];
  aiReady: Ranked<I>[];
  revenueMoves: Ranked<I>[];
} {
  const rank = (rows: I[]) =>
    rows.slice(0, limit).map((row) => ({ row, recommendation: recommendedItemAction(row, today) }));
  return {
    overdue: rank(
      items
        .filter((i) => isOverdue(i, today))
        .sort(
          (a, b) =>
            a.priority - b.priority ||
            (a.due_date ?? "").localeCompare(b.due_date ?? "") ||
            byPriorityThenValue(a, b),
        ),
    ),
    blocked: rank(items.filter((i) => i.status === "blocked").sort(byPriorityThenValue)),
    roadblocks: roadblocks
      .filter((r) => r.status !== "resolved")
      .sort(
        (a, b) =>
          (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9) ||
          (a.target_date ?? "9999").localeCompare(b.target_date ?? "9999") ||
          a.title.localeCompare(b.title),
      )
      .slice(0, limit)
      .map((row) => ({ row, recommendation: recommendedRoadblockAction(row) })),
    aiReady: rank(items.filter(isAiReady).sort(byPriorityThenValue)),
    revenueMoves: rank(
      items
        .filter((i) => isPipelineItem(i) && i.status !== "blocked" && weightedValueCents(i) > 0)
        .sort(
          (a, b) =>
            weightedValueCents(b) - weightedValueCents(a) ||
            a.priority - b.priority ||
            a.title.localeCompare(b.title),
        ),
    ),
  };
}

export type ProjectComparison<P> = {
  project: P;
  activeWork: number;
  blockedWork: number;
  openRoadblocks: number;
  mrrCents: number;
  weightedPipelineCents: number;
};

/** Highest priority first, then the largest weighted pipeline. */
export function compareProjects<P extends ProjectRow>(
  projects: readonly P[],
  items: readonly ItemRow[],
  roadblocks: readonly RoadblockRow[],
): ProjectComparison<P>[] {
  return projects
    .map((project) => {
      const own = items.filter((i) => i.project_id === project.id);
      return {
        project,
        activeWork: own.filter((i) => isOpenItem(i) && i.status !== "blocked").length,
        blockedWork: own.filter((i) => i.status === "blocked").length,
        openRoadblocks: roadblocks.filter(
          (r) => r.project_id === project.id && r.status !== "resolved",
        ).length,
        mrrCents: project.current_mrr_cents,
        weightedPipelineCents: own
          .filter(isPipelineItem)
          .reduce((sum, i) => sum + weightedValueCents(i), 0),
      };
    })
    .sort(
      (a, b) =>
        a.project.priority - b.project.priority ||
        b.weightedPipelineCents - a.weightedPipelineCents ||
        a.project.sort_order - b.project.sort_order ||
        a.project.name.localeCompare(b.project.name),
    );
}

export type TemplateRow = {
  name: string;
  template_type: string;
  default_fields: unknown;
  checklist: unknown;
};

export function templateChecklist(template: Pick<TemplateRow, "checklist">): string[] {
  return Array.isArray(template.checklist)
    ? template.checklist.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    : [];
}

/** Turns a template into a starting command record. Only known-safe defaults are copied. */
export function templateToItemDraft(template: TemplateRow): Record<string, string | boolean> {
  const fields =
    template.default_fields && typeof template.default_fields === "object"
      ? (template.default_fields as Record<string, unknown>)
      : {};
  const draft: Record<string, string | boolean> = {
    item_type: (ITEM_TYPES as readonly string[]).includes(template.template_type)
      ? template.template_type
      : "next_action",
    title: `${template.name}: `,
    summary: templateChecklist(template)
      .map((step) => `- ${step}`)
      .join("\n"),
  };
  const mode = fields["delivery_mode"];
  if (typeof mode === "string" && (DELIVERY_MODES as readonly string[]).includes(mode)) {
    draft["delivery_mode"] = mode;
  }
  if (typeof fields["next_action"] === "string") draft["next_action"] = fields["next_action"];
  if (fields["approval_required"] === true) {
    draft["approval_required"] = true;
    draft["approval_status"] = "pending";
  }
  return draft;
}

export const STANDARD_TEMPLATES: (TemplateRow & { description: string })[] = [
  {
    name: "Offer Launch",
    template_type: "offer",
    description: "Take an offer from idea to verified live.",
    default_fields: {
      delivery_mode: "async",
      approval_required: true,
      next_action: "Define the outcome, price and who it is for",
    },
    checklist: [
      "Define the outcome, price and who it is for",
      "Research demand and comparable offers",
      "Get owner approval on offer and price",
      "Build the offer page and checkout",
      "Test the full purchase path",
      "Deploy and record evidence of the live page",
      "Confirm the first payment before marking revenue producing",
    ],
  },
  {
    name: "Campaign Launch",
    template_type: "campaign",
    description: "Plan, build and verify a tracked campaign.",
    default_fields: {
      delivery_mode: "async",
      approval_required: true,
      next_action: "Choose the audience, offer and tracked link",
    },
    checklist: [
      "Choose the audience, offer and tracked link",
      "Draft copy and creative",
      "Get owner approval on copy and budget",
      "Build and test tracking end to end",
      "Launch and record evidence it is live",
      "Review leads and booked calls after the first week",
    ],
  },
  {
    name: "Partner Launch",
    template_type: "partner",
    description: "Bring a partner from first conversation to an active agreement.",
    default_fields: {
      delivery_mode: "virtual",
      approval_required: true,
      next_action: "Confirm partner fit and the shared goal",
    },
    checklist: [
      "Confirm partner fit and the shared goal",
      "Agree terms and who owns what",
      "Get owner approval on terms",
      "Set up shared access and tracking",
      "Run the first joint action",
      "Record evidence of the first result",
    ],
  },
  {
    name: "Outreach Sequence",
    template_type: "follow_up",
    description: "A consent-aware outreach sequence with owner approval before sending.",
    default_fields: {
      delivery_mode: "async",
      approval_required: true,
      next_action: "Build the list and confirm consent and do-not-contact status",
    },
    checklist: [
      "Build the list and confirm consent and do-not-contact status",
      "Draft each message in the sequence",
      "Get owner approval before anything is sent",
      "Send and log replies in uGotLeads",
      "Book calls by phone or virtual meeting",
      "Record outcomes and next follow-up",
    ],
  },
  {
    name: "Client Delivery",
    template_type: "client_delivery",
    description: "Deliver client work remotely and verify it with evidence.",
    default_fields: {
      delivery_mode: "virtual",
      approval_required: false,
      next_action: "Confirm scope, deadline and access",
    },
    checklist: [
      "Confirm scope, deadline and access",
      "Build the deliverable",
      "Test against the agreed scope",
      "Deliver and walk the client through it remotely",
      "Record evidence of delivery and client sign-off",
    ],
  },
];
