import { describe, expect, it } from "vitest";
import {
  AI_GATE_NOTICE,
  GATE_CATEGORIES,
  GATE_QUICK_STARTS,
  GATE_STATUSES,
  applyGateHealth,
  buildGateAttention,
  countGates,
  effectiveGateStatus,
  filterGates,
  gatesBlockingItem,
  isBlockingGate,
  isReviewUpcoming,
  recommendedGateAction,
  validateGate,
  type GateRow,
} from "./release-gates";
import { DELIVERY_MODES, STANDARD_TEMPLATES } from "./command-center";

const TODAY = "2026-12-15";
const gate = (over: Partial<GateRow> = {}): GateRow => ({
  id: "g1",
  project_id: null,
  command_item_id: "item-1",
  category: "legal",
  risk_level: "medium",
  status: "assessing",
  issue_summary: "Offer claims",
  ai_assessment: null,
  recommended_next_step: null,
  required_authority_type: null,
  authority_name: null,
  ai_agent: null,
  evidence_note: null,
  approved_at: null,
  expires_at: null,
  review_due_at: null,
  ...over,
});
const approved = (over: Partial<GateRow> = {}) =>
  gate({
    status: "approved",
    authority_name: "Outside counsel",
    evidence_note: "Signed memo",
    approved_at: "2026-11-01",
    ...over,
  });

describe("release gate options", () => {
  it("offers exactly the required categories and statuses", () => {
    expect([...GATE_CATEGORIES]).toEqual([
      "legal",
      "compliance",
      "contract",
      "privacy",
      "security",
      "financial",
      "platform_policy",
    ]);
    expect([...GATE_STATUSES]).toEqual([
      "assessing",
      "authority_required",
      "approved",
      "rejected",
      "expired",
      "waived",
    ]);
  });
  it("does not present AI as counsel or the final authority", () => {
    expect(AI_GATE_NOTICE).toContain("not licensed counsel");
    expect(AI_GATE_NOTICE).toContain("never the final regulated authority");
  });
  it("keeps delivery remote-only and the five standard templates", () => {
    expect([...DELIVERY_MODES]).toEqual(["async", "virtual", "phone", "webinar"]);
    expect(STANDARD_TEMPLATES.map((t) => t.name)).toEqual([
      "Offer Launch",
      "Campaign Launch",
      "Partner Launch",
      "Outreach Sequence",
      "Client Delivery",
    ]);
  });
  it("quick starts begin in assessing with no approval, authority or evidence prefilled", () => {
    expect(GATE_QUICK_STARTS.length).toBeGreaterThan(0);
    for (const q of GATE_QUICK_STARTS) {
      expect(q.draft["status"]).toBe("assessing");
      expect(q.draft["authority_name"]).toBeUndefined();
      expect(q.draft["evidence_note"]).toBeUndefined();
      expect(q.draft["approved_at"]).toBeUndefined();
      expect(GATE_CATEGORIES as readonly string[]).toContain(q.draft["category"]);
    }
  });
});

describe("blocking rules", () => {
  it.each(["assessing", "authority_required", "rejected", "expired"])("%s blocks", (status) => {
    expect(isBlockingGate(gate({ status }), TODAY)).toBe(true);
  });
  it("approved and current does not block; waived does not block", () => {
    expect(isBlockingGate(approved(), TODAY)).toBe(false);
    expect(isBlockingGate(approved({ expires_at: TODAY }), TODAY)).toBe(false);
    expect(isBlockingGate(gate({ status: "waived" }), TODAY)).toBe(false);
  });
  it("approved but past its expiry date counts as expired and blocks", () => {
    const g = approved({ expires_at: "2026-12-14" });
    expect(effectiveGateStatus(g, TODAY)).toBe("expired");
    expect(isBlockingGate(g, TODAY)).toBe(true);
  });
  it("only gates linked to the record block it; ordinary records need no gate", () => {
    const gates = [
      gate({ id: "a", command_item_id: "item-1" }),
      gate({ id: "b", command_item_id: "item-2" }),
      gate({ id: "c", command_item_id: null, project_id: "p1" }),
      approved({ id: "d", command_item_id: "item-1" }),
    ];
    expect(gatesBlockingItem("item-1", gates, TODAY).map((g) => g.id)).toEqual(["a"]);
    expect(gatesBlockingItem("item-3", gates, TODAY)).toEqual([]);
    expect(gatesBlockingItem("item-1", [], TODAY)).toEqual([]);
  });
});

describe("validateGate", () => {
  it("approved needs authority name, evidence note and approval date", () => {
    const full = {
      status: "approved",
      authority_name: "Counsel",
      evidence_note: "Memo",
      approved_at: "2026-12-01",
    };
    expect(validateGate(full)).toBeNull();
    expect(validateGate({ ...full, authority_name: " " })).toMatch(/authority/i);
    expect(validateGate({ ...full, evidence_note: "" })).toMatch(/evidence/i);
    expect(validateGate({ ...full, approved_at: null })).toMatch(/approval date/i);
  });
  it("waived needs authority name and evidence note", () => {
    expect(
      validateGate({ status: "waived", authority_name: "Star Riley", evidence_note: "Why" }),
    ).toBeNull();
    expect(validateGate({ status: "waived", evidence_note: "Why" })).toMatch(/authority/i);
    expect(validateGate({ status: "waived", authority_name: "Star Riley" })).toMatch(/evidence/i);
  });
  it("authority required needs the required authority type", () => {
    expect(validateGate({ status: "authority_required" })).toMatch(/authority type/i);
    expect(
      validateGate({ status: "authority_required", required_authority_type: "Licensed attorney" }),
    ).toBeNull();
  });
  it("assessing and rejected need nothing extra; expiry cannot precede approval", () => {
    expect(validateGate({ status: "assessing" })).toBeNull();
    expect(validateGate({ status: "rejected" })).toBeNull();
    expect(
      validateGate({
        status: "approved",
        authority_name: "A",
        evidence_note: "B",
        approved_at: "2026-12-10",
        expires_at: "2026-12-01",
      }),
    ).toMatch(/expiry/i);
  });
});

describe("recommended next step", () => {
  it("puts AI preparation first when no assessment exists", () => {
    expect(recommendedGateAction(gate({ ai_agent: "SAGE" }), TODAY)).toMatch(/^Have SAGE classify/);
  });
  it("names a human only when a required authority is stored", () => {
    const without = recommendedGateAction(gate({ ai_assessment: "Low risk" }), TODAY);
    expect(without).not.toMatch(/attorney|counsel|lawyer/i);
    const withAuthority = recommendedGateAction(
      gate({
        status: "authority_required",
        ai_assessment: "Needs review",
        required_authority_type: "Licensed attorney",
      }),
      TODAY,
    );
    expect(withAuthority).toContain("Licensed attorney");
  });
  it("still prepares with AI first even when an authority is required", () => {
    const text = recommendedGateAction(
      gate({ status: "authority_required", required_authority_type: "Licensed attorney" }),
      TODAY,
    );
    expect(text.indexOf("an AI agent")).toBeLessThan(text.indexOf("Licensed attorney"));
    expect(text.indexOf("an AI agent")).toBeGreaterThan(-1);
  });
  it("uses the stored next step once the assessment is prepared", () => {
    expect(
      recommendedGateAction(
        gate({ ai_assessment: "Done", recommended_next_step: "Send memo Friday" }),
        TODAY,
      ),
    ).toBe("Send memo Friday");
  });
  it("tells the owner not to release a rejected gate and to renew an expired one", () => {
    expect(recommendedGateAction(gate({ status: "rejected" }), TODAY)).toMatch(/^Do not release/);
    expect(recommendedGateAction(approved({ expires_at: "2026-12-01" }), TODAY)).toMatch(
      /^Approval has expired/,
    );
  });
});

describe("daily execution and operating health", () => {
  const gates = [
    gate({ id: "assess", status: "assessing" }),
    gate({ id: "auth", status: "authority_required", required_authority_type: "CPA" }),
    gate({ id: "rej", status: "rejected" }),
    approved({ id: "exp", expires_at: "2026-12-01" }),
    approved({ id: "soon", review_due_at: "2026-12-20" }),
    approved({ id: "later", review_due_at: "2027-06-01" }),
    gate({ id: "storedexp", status: "expired", risk_level: "critical" }),
  ];
  it("surfaces expired, rejected, authority-required and upcoming-review gates, worst first", () => {
    const list = buildGateAttention(gates, TODAY);
    expect(list.map((g) => [g.row.id, g.reason])).toEqual([
      ["storedexp", "expired"],
      ["exp", "expired"],
      ["rej", "rejected"],
      ["auth", "authority_required"],
      ["soon", "upcoming_review"],
    ]);
    expect(list.every((g) => g.recommendation.length > 0)).toBe(true);
  });
  it("review window is 14 days and ignores gates that are not cleared", () => {
    expect(isReviewUpcoming(approved({ review_due_at: "2026-12-29" }), TODAY)).toBe(true);
    expect(isReviewUpcoming(approved({ review_due_at: "2026-12-30" }), TODAY)).toBe(false);
    expect(isReviewUpcoming(approved({ expires_at: "2026-12-20" }), TODAY)).toBe(true);
    expect(isReviewUpcoming(gate({ status: "assessing", review_due_at: TODAY }), TODAY)).toBe(
      false,
    );
  });
  it("counts each gate once by its effective status", () => {
    expect(countGates(gates, TODAY)).toEqual({
      total: 7,
      expired: 2,
      rejected: 1,
      authorityRequired: 1,
      assessing: 1,
      upcomingReview: 1,
      criticalBlocking: 1,
    });
  });
  it("gates can only worsen operating health", () => {
    const none = countGates([], TODAY);
    expect(applyGateHealth("on_track", none)).toBe("on_track");
    expect(applyGateHealth("no_data", none)).toBe("no_data");
    expect(applyGateHealth("on_track", countGates([gate({ status: "rejected" })], TODAY))).toBe(
      "at_risk",
    );
    expect(
      applyGateHealth("on_track", countGates([approved({ expires_at: "2026-01-01" })], TODAY)),
    ).toBe("at_risk");
    expect(applyGateHealth("on_track", countGates([gate()], TODAY))).toBe("needs_attention");
    expect(applyGateHealth("at_risk", countGates([gate()], TODAY))).toBe("at_risk");
    expect(applyGateHealth("no_data", countGates([approved()], TODAY))).toBe("on_track");
    expect(applyGateHealth("needs_attention", countGates([approved()], TODAY))).toBe(
      "needs_attention",
    );
  });
  it("filters by project and by effective status", () => {
    const rows = [
      gate({ id: "a", project_id: "p1" }),
      approved({ id: "b", project_id: "p1", expires_at: "2026-01-01" }),
      approved({ id: "c", project_id: "p2" }),
    ];
    expect(filterGates(rows, "p1", null, TODAY).map((g) => g.id)).toEqual(["a", "b"]);
    expect(filterGates(rows, null, "expired", TODAY).map((g) => g.id)).toEqual(["b"]);
    expect(filterGates(rows, null, "approved", TODAY).map((g) => g.id)).toEqual(["c"]);
    expect(filterGates(rows, "p2", "assessing", TODAY)).toEqual([]);
  });
});
