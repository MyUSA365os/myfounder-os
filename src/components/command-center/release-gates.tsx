import { useState } from "react";
import { Plus, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Section } from "@/components/dashboard/section";
import type { ReleaseGate } from "@/hooks/useCommandCenter";
import { label, safeHttpUrl } from "@/lib/command-center";
import {
  AI_GATE_NOTICE,
  GATE_QUICK_STARTS,
  GATE_STATUSES,
  effectiveGateStatus,
  filterGates,
  isReviewUpcoming,
  recommendedGateAction,
  type GateAttention,
  type GateReason,
} from "@/lib/release-gates";
import { cn } from "@/lib/utils";
import { EditButton, Empty, Fact, OutLink, RankedRow } from "./parts";
import { selectClass, type FormValues } from "./record-dialog";

const RISK_BADGE: Record<string, string> = {
  critical: "border-destructive/40 bg-destructive/10 text-destructive",
  high: "border-warning/50 bg-warning/15 text-foreground",
  medium: "border-border bg-muted text-foreground",
  low: "border-border bg-background text-muted-foreground",
};
const STATUS_BADGE: Record<string, string> = {
  expired: "border-destructive/40 bg-destructive/10 text-destructive",
  rejected: "border-destructive/40 bg-destructive/10 text-destructive",
  authority_required: "border-warning/50 bg-warning/15 text-foreground",
  assessing: "border-border bg-muted text-foreground",
  approved: "border-accent/40 bg-accent/10 text-foreground",
  waived: "border-border bg-background text-muted-foreground",
};
const REASON_LABEL: Record<GateReason, string> = {
  expired: "Expired",
  rejected: "Rejected",
  authority_required: "Authority required",
  upcoming_review: "Review coming up",
};

export function GateAttentionList({
  rows,
  projectName,
  onOpen,
}: {
  rows: GateAttention<ReleaseGate>[];
  projectName: (id: string | null) => string;
  onOpen: (gate: ReleaseGate) => void;
}) {
  return (
    <Section
      title="Release gates needing action"
      description="Expired, rejected, authority required and reviews coming up. AI prepares first."
      action={<ShieldCheck className="h-4 w-4 text-muted-foreground" />}
    >
      {rows.length === 0 ? (
        <Empty>No release gates need action.</Empty>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map(({ row, reason, recommendation }) => (
            <RankedRow
              key={row.id}
              title={row.issue_summary}
              meta={`${REASON_LABEL[reason]} · ${label(row.risk_level)} risk · ${label(row.category)} · ${projectName(row.project_id)}`}
              recommendation={recommendation}
              onOpen={() => onOpen(row)}
            />
          ))}
        </ul>
      )}
    </Section>
  );
}

export function ReleaseGatesView({
  gates,
  today,
  projectName,
  itemTitle,
  onAdd,
  onEdit,
}: {
  /** Already limited to the selected project. */
  gates: ReleaseGate[];
  today: string;
  projectName: (id: string | null) => string;
  itemTitle: (id: string) => string | null;
  onAdd: (draft: FormValues) => void;
  onEdit: (gate: ReleaseGate) => void;
}) {
  const [status, setStatus] = useState("all");
  const shown = filterGates(gates, null, status === "all" ? null : status, today);

  return (
    <div className="space-y-4">
      <Section
        title="Release Gates"
        description="A linked command record cannot become verified live or revenue producing until its gates are approved and current, or waived. Records with no gate are not held."
      >
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {AI_GATE_NOTICE}
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-56">
            <Label htmlFor="cc-gate-status-filter">Gate status</Label>
            <select
              id="cc-gate-status-filter"
              className={cn(selectClass, "mt-1.5")}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">All statuses</option>
              {GATE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-muted-foreground sm:ml-auto">
            {shown.length} of {gates.length} shown
          </p>
        </div>
        <div className="mt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Quick start
          </h3>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {GATE_QUICK_STARTS.map((q) => (
              <li key={q.name} className="flex flex-col rounded-lg border border-border p-3">
                <p className="text-sm font-medium text-foreground">{q.name}</p>
                <p className="mt-0.5 flex-1 text-xs text-muted-foreground">{q.description}</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-3 self-start"
                  aria-label={`Start ${q.name}`}
                  onClick={() => onAdd(q.draft)}
                >
                  <Plus className="mr-1.5 h-4 w-4" /> Start gate
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {shown.length === 0 ? (
        <Section title={gates.length === 0 ? "No release gates yet" : "No gates match"}>
          <Empty>
            {gates.length === 0
              ? "Add a gate only where work has legal, compliance, contract, privacy, security, financial or platform policy sensitivity."
              : "No release gates have this status."}
          </Empty>
        </Section>
      ) : (
        shown.map((g) => {
          const effective = effectiveGateStatus(g, today);
          const evidence = safeHttpUrl(g.evidence_url);
          const linked = g.command_item_id ? itemTitle(g.command_item_id) : null;
          const authority = [g.required_authority_type?.trim(), g.authority_name?.trim()]
            .filter(Boolean)
            .join(" · ");
          const dates = [
            g.approved_at ? `Approved ${g.approved_at}` : null,
            g.expires_at ? `Expires ${g.expires_at}` : null,
            g.review_due_at ? `Review due ${g.review_due_at}` : null,
          ]
            .filter(Boolean)
            .join("\n");
          return (
            <article key={g.id} className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground">{g.issue_summary}</h3>
                    <Badge variant="outline" className={STATUS_BADGE[effective]}>
                      {label(effective)}
                    </Badge>
                    <Badge variant="outline" className={RISK_BADGE[g.risk_level]}>
                      {label(g.risk_level)} risk
                    </Badge>
                    {effective !== "expired" && isReviewUpcoming(g, today) && (
                      <Badge variant="outline" className={STATUS_BADGE["authority_required"]}>
                        Review coming up
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {label(g.category)} · {projectName(g.project_id)}
                    {g.jurisdiction ? ` · ${g.jurisdiction}` : ""} · Owner:{" "}
                    {g.human_owner || "Unassigned"} · AI agent: {g.ai_agent || "Unassigned"}
                  </p>
                  <p className="mt-1 text-xs text-foreground">
                    {linked
                      ? `Holds: ${linked}`
                      : "Not linked to a command record, so it holds no record."}
                  </p>
                  {effective === "expired" && g.status === "approved" && (
                    <p className="mt-1 text-xs text-destructive">
                      The approval passed its expiry date, so this gate counts as expired.
                    </p>
                  )}
                </div>
                <EditButton name={g.issue_summary} onClick={() => onEdit(g)} />
              </div>
              <dl className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <Fact term="Recommended Next Step" value={recommendedGateAction(g, today)} />
                <Fact term="AI Assessment (preparation only)" value={g.ai_assessment} />
                <Fact term="Required Authority" value={authority || null} />
                <Fact term="Decision" value={g.decision_summary} />
                <Fact term="Evidence" value={g.evidence_note}>
                  {evidence && <OutLink href={evidence}>Open evidence</OutLink>}
                </Fact>
                <Fact term="Dates" value={dates || null} />
              </dl>
            </article>
          );
        })
      )}
    </div>
  );
}
