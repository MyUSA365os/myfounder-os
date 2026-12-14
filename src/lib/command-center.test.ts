import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DELIVERY_MODES,
  STANDARD_TEMPLATES,
  buildDailyExecution,
  compareProjects,
  hasEvidence,
  requiresEvidence,
  safeHttpUrl,
  slugifyProjectName,
  summarize,
  templateToItemDraft,
  uniqueProjectSlug,
  type ItemRow,
  type ProjectRow,
  type RoadblockRow,
} from "./command-center";

const TODAY = "2026-12-14";
const item = (over: Partial<ItemRow> & { id: string }): ItemRow => ({
  project_id: null,
  title: over.id,
  status: "in_progress",
  priority: 3,
  ai_agent: null,
  next_action: null,
  due_date: null,
  blocked_reason: null,
  revenue_potential_cents: 0,
  probability_pct: 0,
  approval_required: false,
  approval_status: "not_required",
  verification_note: null,
  ...over,
});
const project = (over: Partial<ProjectRow> & { id: string }): ProjectRow => ({
  name: over.id,
  slug: over.id,
  status: "active",
  priority: 3,
  sort_order: 0,
  current_mrr_cents: 0,
  current_one_time_revenue_cents: 0,
  ...over,
});
const roadblock = (over: Partial<RoadblockRow> & { id: string }): RoadblockRow => ({
  project_id: null,
  title: over.id,
  severity: "medium",
  status: "open",
  next_action: null,
  permanent_fix: null,
  authority_required: null,
  target_date: null,
  ...over,
});

describe("Command Center summary", () => {
  it("shows zero revenue and no health claim when nothing is recorded", () => {
    const s = summarize([], [], [], TODAY);
    assert.deepEqual(
      [s.recurringCents, s.oneTimeCents, s.weightedPipelineCents, s.health.level],
      [0, 0, 0, "no_data"],
    );
  });
  it("totals recurring and one-time revenue from non-archived projects only", () => {
    const s = summarize(
      [
        project({ id: "a", current_mrr_cents: 150000, current_one_time_revenue_cents: 20000 }),
        project({ id: "b", current_mrr_cents: 50000 }),
        project({ id: "old", status: "archived", current_mrr_cents: 999900 }),
      ],
      [],
      [],
      TODAY,
    );
    assert.equal(s.recurringCents, 200000);
    assert.equal(s.oneTimeCents, 20000);
  });
  it("weights pipeline by probability and leaves out closed or already-producing work", () => {
    const s = summarize(
      [],
      [
        item({ id: "open", revenue_potential_cents: 1000000, probability_pct: 25 }),
        item({
          id: "done",
          status: "completed",
          revenue_potential_cents: 1000000,
          probability_pct: 100,
        }),
        item({
          id: "paid",
          status: "revenue_producing",
          revenue_potential_cents: 500000,
          probability_pct: 100,
        }),
        item({
          id: "dead",
          status: "cancelled",
          revenue_potential_cents: 500000,
          probability_pct: 90,
        }),
      ],
      [],
      TODAY,
    );
    assert.equal(s.weightedPipelineCents, 250000);
  });
  it("rates health from overdue work, blocked work and open roadblocks", () => {
    assert.equal(summarize([], [item({ id: "ok" })], [], TODAY).health.level, "on_track");
    assert.equal(
      summarize([], [item({ id: "late", due_date: "2026-12-13" })], [], TODAY).health.level,
      "needs_attention",
    );
    const risky = summarize([], [], [roadblock({ id: "r", severity: "critical" })], TODAY);
    assert.equal(risky.health.level, "at_risk");
    assert.equal(
      summarize([], [], [roadblock({ id: "r", severity: "critical", status: "resolved" })], TODAY)
        .health.level,
      "on_track",
    );
  });
  it("does not count work due today as overdue", () => {
    assert.equal(summarize([], [item({ id: "t", due_date: TODAY })], [], TODAY).health.overdue, 0);
  });
});

describe("Daily execution ranking", () => {
  const items = [
    item({ id: "late-low", priority: 4, due_date: "2026-12-01" }),
    item({ id: "late-top", priority: 1, due_date: "2026-12-10" }),
    item({ id: "late-done", status: "completed", due_date: "2026-12-01" }),
    item({ id: "stuck", status: "blocked", blocked_reason: "No ad account access" }),
    item({
      id: "ai",
      status: "ready",
      ai_agent: "Sage",
      revenue_potential_cents: 100000,
      probability_pct: 50,
    }),
    item({
      id: "ai-waiting",
      status: "ready",
      ai_agent: "Sage",
      approval_required: true,
      approval_status: "pending",
    }),
    item({ id: "no-agent", status: "ready" }),
    item({
      id: "big",
      revenue_potential_cents: 1000000,
      probability_pct: 60,
      next_action: "Send proposal",
    }),
    item({ id: "small", revenue_potential_cents: 1000000, probability_pct: 10 }),
  ];
  const daily = buildDailyExecution(
    items,
    [
      roadblock({ id: "minor", severity: "low" }),
      roadblock({ id: "major", severity: "critical" }),
      roadblock({ id: "fixed", severity: "critical", status: "resolved" }),
    ],
    TODAY,
  );
  it("puts the highest-priority overdue work first and ignores closed work", () => {
    assert.deepEqual(
      daily.overdue.map((r) => r.row.id),
      ["late-top", "late-low"],
    );
  });
  it("surfaces blocked work with the blocker as the recommended action", () => {
    assert.deepEqual(
      daily.blocked.map((r) => r.row.id),
      ["stuck"],
    );
    assert.equal(daily.blocked[0]?.recommendation, "Clear the blocker: No ad account access");
  });
  it("ranks unresolved roadblocks by severity and leaves resolved ones out", () => {
    assert.deepEqual(
      daily.roadblocks.map((r) => r.row.id),
      ["major", "minor"],
    );
    assert.equal(daily.roadblocks[0]?.recommendation, "Define the permanent fix.");
  });
  it("treats work as AI-ready only with an agent and no pending approval", () => {
    assert.deepEqual(
      daily.aiReady.map((r) => r.row.id),
      ["ai"],
    );
  });
  it("orders revenue moves by weighted value and skips blocked or zero-value work", () => {
    assert.deepEqual(
      daily.revenueMoves.map((r) => r.row.id),
      ["big", "small", "ai"],
    );
    assert.equal(daily.revenueMoves[0]?.recommendation, "Send proposal");
  });
  it("caps each list at the limit", () => {
    const many = Array.from({ length: 9 }, (_, n) => item({ id: `b${n}`, status: "blocked" }));
    assert.equal(buildDailyExecution(many, [], TODAY).blocked.length, 5);
  });
});

describe("Project comparison", () => {
  it("compares active work, blocked work, MRR and weighted pipeline per project", () => {
    const rows = compareProjects(
      [
        project({ id: "p-low", priority: 3, current_mrr_cents: 10000 }),
        project({ id: "p-top", priority: 1 }),
      ],
      [
        item({
          id: "1",
          project_id: "p-low",
          revenue_potential_cents: 200000,
          probability_pct: 50,
        }),
        item({ id: "2", project_id: "p-low", status: "blocked" }),
        item({ id: "3", project_id: "p-low", status: "completed" }),
        item({ id: "4", project_id: "p-top" }),
        item({ id: "5", project_id: null, revenue_potential_cents: 900000, probability_pct: 100 }),
      ],
      [roadblock({ id: "r", project_id: "p-low" })],
    );
    assert.deepEqual(
      rows.map((r) => r.project.id),
      ["p-top", "p-low"],
    );
    const low = rows[1];
    assert.deepEqual(
      [
        low?.activeWork,
        low?.blockedWork,
        low?.openRoadblocks,
        low?.mrrCents,
        low?.weightedPipelineCents,
      ],
      [1, 1, 1, 10000, 100000],
    );
  });
});

describe("Project slugs", () => {
  it("builds lowercase hyphenated slugs", () => {
    assert.equal(slugifyProjectName("  MyUSA Local — AI 1st OS!  "), "myusa-local-ai-1st-os");
    assert.equal(slugifyProjectName("Café Río"), "cafe-rio");
  });
  it("falls back when a name has no usable characters", () => {
    assert.equal(slugifyProjectName("!!!"), "project");
  });
  it("keeps slugs unique within a workspace", () => {
    assert.equal(uniqueProjectSlug("CleanMyTap", []), "cleanmytap");
    assert.equal(uniqueProjectSlug("CleanMyTap", ["cleanmytap"]), "cleanmytap-2");
    assert.equal(uniqueProjectSlug("CleanMyTap", ["cleanmytap", "cleanmytap-2"]), "cleanmytap-3");
  });
});

describe("Operating rules", () => {
  it("offers only async, virtual, phone and webinar delivery", () => {
    assert.deepEqual([...DELIVERY_MODES], ["async", "virtual", "phone", "webinar"]);
  });
  it("requires evidence for verified live and revenue producing only", () => {
    assert.equal(requiresEvidence("verified_live"), true);
    assert.equal(requiresEvidence("revenue_producing"), true);
    assert.equal(requiresEvidence("deployed"), false);
    assert.equal(hasEvidence("   "), false);
    assert.equal(hasEvidence("Checkout page live, test order #1 paid"), true);
  });
  it("ships the five standard templates with no revenue amounts and remote delivery", () => {
    assert.deepEqual(
      STANDARD_TEMPLATES.map((t) => t.name),
      ["Offer Launch", "Campaign Launch", "Partner Launch", "Outreach Sequence", "Client Delivery"],
    );
    for (const t of STANDARD_TEMPLATES) {
      const draft = templateToItemDraft(t);
      assert.ok((DELIVERY_MODES as readonly string[]).includes(String(draft["delivery_mode"])));
      assert.equal(JSON.stringify(t).includes("cents"), false);
    }
  });
  it("only accepts plain http(s) links", () => {
    assert.equal(safeHttpUrl("https://example.com/a"), "https://example.com/a");
    assert.equal(safeHttpUrl("javascript:alert(1)"), null);
    assert.equal(safeHttpUrl("https://user:pw@example.com"), null);
    assert.equal(safeHttpUrl(""), null);
  });
});
