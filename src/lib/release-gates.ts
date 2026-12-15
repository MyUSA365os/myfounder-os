// Pure rules for permanent release gates in the MyUSA AI 1st OS Revenue Command Center.
// No I/O here. The database enforces the same rules, so no client can bypass them.
import type { HealthLevel } from "./command-center";

export const GATE_CATEGORIES = [
  "legal",
  "compliance",
  "contract",
  "privacy",
  "security",
  "financial",
  "platform_policy",
] as const;
export const GATE_RISK_LEVELS = ["low", "medium", "high", "critical"] as const;
export const GATE_STATUSES = [
  "assessing",
  "authority_required",
  "approved",
  "rejected",
  "expired",
  "waived",
] as const;
export type GateStatus = (typeof GATE_STATUSES)[number];

/** Shown wherever AI output appears on a gate. */
export const AI_GATE_NOTICE =
  "AI classifies, prepares and recommends. It is not licensed counsel and is never the final regulated authority. The required authority named on the gate makes the decision.";

export const UPCOMING_REVIEW_DAYS = 14;
const BLOCKING: readonly string[] = ["assessing", "authority_required", "rejected", "expired"];
const RISK_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export type GateRow = {
  id: string;
  project_id: string | null;
  command_item_id: string | null;
  category: string;
  risk_level: string;
  status: string;
  issue_summary: string;
  ai_assessment: string | null;
  recommended_next_step: string | null;
  required_authority_type: string | null;
  authority_name: string | null;
  ai_agent: string | null;
  evidence_note: string | null;
  approved_at: string | null;
  expires_at: string | null;
  review_due_at: string | null;
};

const filled = (value: string | null | undefined): value is string =>
  Boolean(value && value.trim().length > 0);

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** An approval past its expiry date counts as expired, whatever the stored status says. */
export function effectiveGateStatus(
  gate: Pick<GateRow, "status" | "expires_at">,
  today: string,
): string {
  if (gate.status === "approved" && gate.expires_at !== null && gate.expires_at < today) {
    return "expired";
  }
  return gate.status;
}

/** Blocking gates stop linked work from becoming verified live or revenue producing. */
export function isBlockingGate(gate: Pick<GateRow, "status" | "expires_at">, today: string) {
  return BLOCKING.includes(effectiveGateStatus(gate, today));
}

/** Only gates linked to the record itself count. Records with no linked gate are never held. */
export function gatesBlockingItem<G extends GateRow>(
  itemId: string,
  gates: readonly G[],
  today: string,
): G[] {
  return gates.filter((g) => g.command_item_id === itemId && isBlockingGate(g, today));
}

/** A cleared gate (approved or waived) with a review or expiry date inside the window. */
export function isReviewUpcoming(
  gate: Pick<GateRow, "status" | "expires_at" | "review_due_at">,
  today: string,
  days = UPCOMING_REVIEW_DAYS,
): boolean {
  const status = effectiveGateStatus(gate, today);
  if (status !== "approved" && status !== "waived") return false;
  const horizon = addDays(today, days);
  const reviewSoon = gate.review_due_at !== null && gate.review_due_at <= horizon;
  const expiresSoon =
    status === "approved" && gate.expires_at !== null && gate.expires_at <= horizon;
  return reviewSoon || expiresSoon;
}

/** Mirrors the database rules so the owner sees the reason before saving. */
export function validateGate(values: {
  status: string;
  authority_name?: string | null;
  evidence_note?: string | null;
  approved_at?: string | null;
  expires_at?: string | null;
  required_authority_type?: string | null;
}): string | null {
  if (values.status === "approved") {
    if (!filled(values.authority_name))
      return "Approved needs the name of the authority who approved.";
    if (!filled(values.evidence_note)) return "Approved needs an evidence note.";
    if (!filled(values.approved_at)) return "Approved needs an approval date.";
  }
  if (values.status === "waived") {
    if (!filled(values.authority_name))
      return "Waived needs the name of the authority who waived it.";
    if (!filled(values.evidence_note)) return "Waived needs an evidence note stating why.";
  }
  if (values.status === "authority_required" && !filled(values.required_authority_type)) {
    return "Authority required needs the required authority type.";
  }
  if (
    filled(values.approved_at) &&
    filled(values.expires_at) &&
    values.expires_at < values.approved_at
  ) {
    return "The expiry date cannot be before the approval date.";
  }
  return null;
}

/** AI preparation comes first. A human is named only when the stored required authority calls for one. */
export function recommendedGateAction(gate: GateRow, today: string): string {
  const agent = filled(gate.ai_agent) ? gate.ai_agent.trim() : "an AI agent";
  const authority = filled(gate.required_authority_type)
    ? gate.required_authority_type.trim()
    : null;
  const named = filled(gate.authority_name) ? ` (${gate.authority_name.trim()})` : "";
  const status = effectiveGateStatus(gate, today);
  if (status === "rejected") {
    return `Do not release. Have ${agent} prepare a revised approach that removes the issue, then reopen the assessment.`;
  }
  if (status === "expired") {
    return authority
      ? `Approval has expired. Have ${agent} prepare the renewal with fresh evidence, then ${authority}${named} decides again.`
      : `Approval has expired. Have ${agent} prepare the renewal with fresh evidence and record a new decision.`;
  }
  if (status === "assessing" || status === "authority_required") {
    if (!filled(gate.ai_assessment)) {
      return authority
        ? `Have ${agent} classify the risk and prepare the assessment and evidence first. ${authority}${named} decides after that.`
        : `Have ${agent} classify the risk and prepare the assessment and evidence.`;
    }
    if (filled(gate.recommended_next_step)) return gate.recommended_next_step.trim();
    if (status === "authority_required") {
      return `The prepared assessment is ready. Send it to ${authority ?? "the required authority"}${named} for a decision.`;
    }
    return authority
      ? `The assessment is prepared. Move this to Authority required so ${authority}${named} can decide.`
      : "The assessment is prepared. Record the decision with evidence, or name the required authority if one is needed.";
  }
  if (isReviewUpcoming(gate, today)) {
    const due = [gate.review_due_at, status === "approved" ? gate.expires_at : null]
      .filter(filled)
      .sort()[0];
    return `Review is due${due ? ` by ${due}` : ""}. Have ${agent} re-check the facts and evidence before then.`;
  }
  return filled(gate.recommended_next_step)
    ? gate.recommended_next_step.trim()
    : "No action needed.";
}

export type GateReason = "expired" | "rejected" | "authority_required" | "upcoming_review";
export type GateAttention<G> = { row: G; reason: GateReason; recommendation: string };
const REASON_RANK: Record<GateReason, number> = {
  expired: 0,
  rejected: 1,
  authority_required: 2,
  upcoming_review: 3,
};

/** Daily Execution: expired, rejected, authority-required and upcoming-review gates, worst first. */
export function buildGateAttention<G extends GateRow>(
  gates: readonly G[],
  today: string,
  limit = 8,
): GateAttention<G>[] {
  const rows: GateAttention<G>[] = [];
  for (const row of gates) {
    const status = effectiveGateStatus(row, today);
    const reason: GateReason | null =
      status === "expired" || status === "rejected" || status === "authority_required"
        ? status
        : isReviewUpcoming(row, today)
          ? "upcoming_review"
          : null;
    if (reason) rows.push({ row, reason, recommendation: recommendedGateAction(row, today) });
  }
  return rows
    .sort(
      (a, b) =>
        REASON_RANK[a.reason] - REASON_RANK[b.reason] ||
        (RISK_RANK[a.row.risk_level] ?? 9) - (RISK_RANK[b.row.risk_level] ?? 9) ||
        a.row.issue_summary.localeCompare(b.row.issue_summary),
    )
    .slice(0, limit);
}

export type GateCounts = {
  total: number;
  expired: number;
  rejected: number;
  authorityRequired: number;
  assessing: number;
  upcomingReview: number;
  criticalBlocking: number;
};

export function countGates(gates: readonly GateRow[], today: string): GateCounts {
  const counts: GateCounts = {
    total: gates.length,
    expired: 0,
    rejected: 0,
    authorityRequired: 0,
    assessing: 0,
    upcomingReview: 0,
    criticalBlocking: 0,
  };
  for (const gate of gates) {
    const status = effectiveGateStatus(gate, today);
    if (status === "expired") counts.expired += 1;
    else if (status === "rejected") counts.rejected += 1;
    else if (status === "authority_required") counts.authorityRequired += 1;
    else if (status === "assessing") counts.assessing += 1;
    else if (isReviewUpcoming(gate, today)) counts.upcomingReview += 1;
    if (gate.risk_level === "critical" && isBlockingGate(gate, today)) counts.criticalBlocking += 1;
  }
  return counts;
}

/** Operating Health can only get worse from gates, never better. */
export function applyGateHealth(base: HealthLevel, counts: GateCounts): HealthLevel {
  if (counts.expired > 0 || counts.rejected > 0 || counts.criticalBlocking > 0) return "at_risk";
  const open = counts.authorityRequired + counts.assessing + counts.upcomingReview;
  if (open > 0 && base !== "at_risk") return "needs_attention";
  if (base === "no_data" && counts.total > 0) return "on_track";
  return base;
}

export function filterGates<G extends GateRow>(
  gates: readonly G[],
  projectId: string | null,
  status: string | null,
  today: string,
): G[] {
  return gates.filter(
    (g) =>
      (!projectId || g.project_id === projectId) &&
      (!status || effectiveGateStatus(g, today) === status),
  );
}

/** Quick starts prefill a new gate. They carry no decision and no approval. */
export const GATE_QUICK_STARTS: {
  name: string;
  description: string;
  draft: Record<string, string>;
}[] = [
  {
    name: "Legal and compliance release gate",
    description: "Claims, offers or outreach that may need a licensed review before release.",
    draft: {
      category: "legal",
      risk_level: "high",
      status: "assessing",
      issue_summary: "Release gate: ",
      recommended_next_step:
        "AI agent classifies the risk, prepares the assessment and evidence, and names the required authority only if one is needed.",
    },
  },
  {
    name: "Privacy and consent gate",
    description: "Contact data, consent and do-not-contact handling before any send.",
    draft: {
      category: "privacy",
      risk_level: "high",
      status: "assessing",
      issue_summary: "Privacy and consent: ",
      recommended_next_step:
        "AI agent documents the data used, the consent basis and do-not-contact handling, then recommends a decision.",
    },
  },
  {
    name: "Contract gate",
    description: "Terms that bind the business: partner, client or vendor agreements.",
    draft: {
      category: "contract",
      risk_level: "medium",
      status: "assessing",
      issue_summary: "Contract terms: ",
      recommended_next_step:
        "AI agent summarizes the terms, obligations and exit conditions and flags anything that needs the required authority.",
    },
  },
  {
    name: "Platform policy gate",
    description: "Ad, messaging or marketplace rules a launch must meet.",
    draft: {
      category: "platform_policy",
      risk_level: "medium",
      status: "assessing",
      issue_summary: "Platform policy: ",
      recommended_next_step:
        "AI agent checks the launch against the platform's published policy and records the evidence.",
    },
  },
];
