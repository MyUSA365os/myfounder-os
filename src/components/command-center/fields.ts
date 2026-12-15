import {
  APPROVAL_STATUSES,
  DELIVERY_MODES,
  ITEM_STATUSES,
  ITEM_TYPES,
  PRIORITY_LABELS,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  REVENUE_TYPES,
  ROADBLOCK_CATEGORIES,
  ROADBLOCK_STATUSES,
  SEVERITIES,
  label,
} from "@/lib/command-center";
import { GATE_CATEGORIES, GATE_RISK_LEVELS, GATE_STATUSES } from "@/lib/release-gates";
import type { FieldDef, FormValues } from "./record-dialog";

const options = (values: readonly string[]) =>
  values.map((value) => ({ value, label: label(value) }));
const priorityOptions = Object.entries(PRIORITY_LABELS).map(([value, text]) => ({
  value,
  label: text,
}));
const priority: FieldDef = {
  name: "priority",
  label: "Priority",
  kind: "select",
  options: priorityOptions,
};

export const PROJECT_COLORS = [
  { value: "chart-1", label: "Emerald" },
  { value: "chart-2", label: "Blue" },
  { value: "chart-3", label: "Amber" },
  { value: "chart-4", label: "Violet" },
  { value: "chart-5", label: "Coral" },
] as const;

export const projectFields: FieldDef[] = [
  { name: "name", label: "Project name", kind: "text", required: true, maxLength: 120, wide: true },
  { name: "project_type", label: "Project type", kind: "select", options: options(PROJECT_TYPES) },
  { name: "status", label: "Status", kind: "select", options: options(PROJECT_STATUSES) },
  priority,
  { name: "color", label: "Color", kind: "select", options: PROJECT_COLORS },
  { name: "human_owner", label: "Human owner", kind: "text" },
  { name: "primary_ai_agent", label: "Primary AI agent", kind: "text" },
  { name: "revenue_model", label: "Revenue model", kind: "text" },
  { name: "website_url", label: "Website", kind: "url" },
  {
    name: "current_mrr_cents",
    label: "Current MRR ($)",
    kind: "money",
    hint: "Enter recorded revenue only.",
  },
  { name: "current_one_time_revenue_cents", label: "Current one-time revenue ($)", kind: "money" },
  { name: "revenue_goal_cents", label: "Revenue goal ($)", kind: "money", nullable: true },
  { name: "sort_order", label: "Sort order", kind: "int" },
  { name: "description", label: "Description", kind: "textarea" },
];
export const projectDefaults: FormValues = {
  project_type: "owned_business",
  status: "active",
  priority: "3",
  color: "chart-1",
  sort_order: "0",
};

export function itemFields(projects: readonly { id: string; name: string }[]): FieldDef[] {
  return [
    { name: "title", label: "Title", kind: "text", required: true, maxLength: 200, wide: true },
    { name: "item_type", label: "Record type", kind: "select", options: options(ITEM_TYPES) },
    projectField(projects),
    { name: "status", label: "Lifecycle status", kind: "select", options: options(ITEM_STATUSES) },
    priority,
    { name: "human_owner", label: "Human owner", kind: "text" },
    { name: "ai_agent", label: "AI agent", kind: "text" },
    { name: "next_action", label: "Next action", kind: "text", wide: true },
    { name: "due_date", label: "Due date", kind: "date" },
    {
      name: "delivery_mode",
      label: "Delivery mode",
      kind: "select",
      options: options(DELIVERY_MODES),
      hint: "Remote only. There is no in-person option.",
    },
    {
      name: "revenue_type",
      label: "Revenue type",
      kind: "select",
      options: options(REVENUE_TYPES),
    },
    { name: "revenue_potential_cents", label: "Revenue potential ($)", kind: "money" },
    { name: "recurring_revenue_cents", label: "Recurring revenue ($/mo)", kind: "money" },
    { name: "one_time_revenue_cents", label: "One-time revenue ($)", kind: "money" },
    { name: "probability_pct", label: "Probability (%)", kind: "int", hint: "0 to 100." },
    {
      name: "approval_status",
      label: "Approval status",
      kind: "select",
      options: options(APPROVAL_STATUSES),
    },
    { name: "approval_required", label: "Owner approval required", kind: "checkbox" },
    { name: "blocked_reason", label: "Blocked reason", kind: "text", wide: true },
    {
      name: "blocker_category",
      label: "Blocker category",
      kind: "select",
      options: [{ value: "", label: "None" }, ...options(ROADBLOCK_CATEGORIES)],
    },
    { name: "source_system", label: "Source system", kind: "text", hint: "For example uGotLeads." },
    { name: "external_ref", label: "External reference", kind: "text" },
    { name: "reference_url", label: "Reference link", kind: "url" },
    { name: "summary", label: "Summary", kind: "textarea" },
    {
      name: "verification_note",
      label: "Verification evidence",
      kind: "textarea",
      hint: "Required before Verified live or Revenue producing. Say what was checked and where.",
    },
  ];
}
export const itemDefaults: FormValues = {
  item_type: "next_action",
  status: "idea",
  priority: "3",
  delivery_mode: "async",
  revenue_type: "none",
  approval_status: "not_required",
  probability_pct: "0",
};

export function roadblockFields(projects: readonly { id: string; name: string }[]): FieldDef[] {
  return [
    { name: "title", label: "Title", kind: "text", required: true, maxLength: 200, wide: true },
    { name: "category", label: "Category", kind: "select", options: options(ROADBLOCK_CATEGORIES) },
    { name: "severity", label: "Severity", kind: "select", options: options(SEVERITIES) },
    { name: "status", label: "Status", kind: "select", options: options(ROADBLOCK_STATUSES) },
    projectField(projects),
    { name: "impact", label: "Impact", kind: "textarea" },
    { name: "details", label: "Details", kind: "textarea" },
    { name: "permanent_fix", label: "Permanent fix", kind: "textarea" },
    { name: "recurrence_prevention", label: "Recurrence prevention", kind: "textarea" },
    { name: "authority_required", label: "Required authority", kind: "text", wide: true },
    { name: "human_owner", label: "Human owner", kind: "text" },
    { name: "ai_agent", label: "AI agent", kind: "text" },
    { name: "next_action", label: "Next action", kind: "text", wide: true },
    { name: "target_date", label: "Target date", kind: "date" },
    { name: "evidence_url", label: "Evidence link", kind: "url" },
    { name: "evidence_note", label: "Evidence note", kind: "textarea" },
  ];
}
export const roadblockDefaults: FormValues = {
  category: "operational",
  severity: "medium",
  status: "open",
};

function projectField(projects: readonly { id: string; name: string }[]): FieldDef {
  return {
    name: "project_id",
    label: "Project",
    kind: "select",
    options: [
      { value: "", label: "No project" },
      ...projects.map((p) => ({ value: p.id, label: p.name })),
    ],
  };
}

export function gateFields(
  projects: readonly { id: string; name: string }[],
  items: readonly { id: string; title: string }[],
): FieldDef[] {
  return [
    {
      name: "issue_summary",
      label: "Issue",
      kind: "text",
      required: true,
      maxLength: 300,
      wide: true,
      hint: "What must be cleared before release.",
    },
    { name: "category", label: "Category", kind: "select", options: options(GATE_CATEGORIES) },
    { name: "risk_level", label: "Risk level", kind: "select", options: options(GATE_RISK_LEVELS) },
    { name: "status", label: "Gate status", kind: "select", options: options(GATE_STATUSES) },
    projectField(projects),
    {
      name: "command_item_id",
      label: "Linked command record",
      kind: "select",
      options: [
        { value: "", label: "No command record" },
        ...items.map((i) => ({ value: i.id, label: i.title })),
      ],
      hint: "A linked record cannot become verified live or revenue producing until this gate is cleared.",
    },
    { name: "jurisdiction", label: "Jurisdiction", kind: "text" },
    {
      name: "ai_assessment",
      label: "AI assessment",
      kind: "textarea",
      hint: "Prepared by an AI agent. It is preparation, not legal advice or a final decision.",
    },
    { name: "recommended_next_step", label: "Recommended next step", kind: "textarea" },
    {
      name: "required_authority_type",
      label: "Required authority type",
      kind: "text",
      hint: "For example licensed attorney, CPA or platform support. Needed for Authority required.",
    },
    {
      name: "authority_name",
      label: "Authority name",
      kind: "text",
      hint: "Who decided. Needed for Approved and Waived.",
    },
    { name: "human_owner", label: "Human owner", kind: "text" },
    { name: "ai_agent", label: "AI agent", kind: "text" },
    { name: "decision_summary", label: "Decision summary", kind: "textarea" },
    { name: "evidence_url", label: "Evidence link", kind: "url" },
    {
      name: "evidence_note",
      label: "Evidence note",
      kind: "textarea",
      hint: "Needed for Approved and Waived. Say what was decided and where the proof is.",
    },
    { name: "approved_at", label: "Approved on", kind: "date" },
    { name: "expires_at", label: "Expires on", kind: "date" },
    { name: "review_due_at", label: "Review due", kind: "date" },
  ];
}
export const gateDefaults: FormValues = {
  category: "legal",
  risk_level: "medium",
  status: "assessing",
};
