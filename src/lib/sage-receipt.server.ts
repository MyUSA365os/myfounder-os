import { z } from "zod";

// Public verification key only (Ed25519, SPKI). Not a secret.
export const SAGE_RECEIPT_PUBLIC_KEY_SPKI =
  "MCowBQYDK2VwAyEAlj2K8mGEsxGkiI/lrWxt4vKtfesFDru76BAOS3Z6WA0=";
export const SAGE_RECEIPT_MAX_LENGTH = 2048;
const MAX_AGE_MS = 10 * 60 * 1000;
const MAX_FUTURE_MS = 60 * 1000;

type Settings = { ownerUid?: string; publicKeySpki?: string };

const count = z.number().int().nonnegative().safe();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/)
  .refine((value) => !Number.isNaN(Date.parse(value)));

const receiptSchema = z
  .object({
    aud: z.literal("founder-sage-325-v1"),
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    provider: z.enum(["idle", "verified", "incomplete"]),
    failures: count,
    unknownRuns: count,
    knownCostMicrocents: count,
    stale: z.literal(false),
    computedAt: isoDate,
    peerDenied: z.literal(true),
    verifiedAt: isoDate,
    discovery: z.literal(true),
    separateRoles: z.literal(true),
    workspaceAndAgencyMatched: z.literal(true),
    founderApi: z.literal(true),
    runs: z.number().int().min(2).max(5),
    costMicrocents: count.nullable(),
  })
  .strict();

export type SageReceipt = {
  day: string;
  provider: "idle" | "verified" | "incomplete";
  failures: number;
  unknownRuns: number;
  knownCostMicrocents: number;
  costMicrocents: number | null;
  runs: number;
  verifiedAt: string;
};
export type SageReceiptResult = { ok: true; receipt: SageReceipt } | { ok: false };

function isFounder(userId: string | undefined, settings: Settings) {
  return !!userId && !!settings.ownerUid && userId === settings.ownerUid;
}

export function sageReceiptAvailability(userId: string | undefined, settings: Settings) {
  return { available: isFounder(userId, settings) };
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function fromBase64Url(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  return fromBase64(padded + "=".repeat((4 - (padded.length % 4)) % 4));
}

// Server-only: verifies a signed status report. The proof is never logged or stored.
export async function verifySageReceipt(
  userId: string | undefined,
  proof: unknown,
  settings: Settings,
  now: number = Date.now(),
): Promise<SageReceiptResult> {
  if (!isFounder(userId, settings)) throw new Error("ACCESS_DENIED");
  const invalid = { ok: false } as const;
  try {
    if (typeof proof !== "string" || proof.length > SAGE_RECEIPT_MAX_LENGTH) return invalid;
    const match = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(proof);
    if (!match || !match[1] || !match[2]) return invalid;
    const payload = fromBase64Url(match[1]);
    const signature = fromBase64Url(match[2]);
    if (signature.length !== 64) return invalid;
    const key = await crypto.subtle.importKey(
      "spki",
      fromBase64(settings.publicKeySpki ?? SAGE_RECEIPT_PUBLIC_KEY_SPKI),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    if (!(await crypto.subtle.verify({ name: "Ed25519" }, key, signature, payload))) return invalid;
    const parsed = receiptSchema.safeParse(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(payload)),
    );
    if (!parsed.success) return invalid;
    const r = parsed.data;
    const verifiedAt = Date.parse(r.verifiedAt);
    const computedAt = Date.parse(r.computedAt);
    if (now - verifiedAt > MAX_AGE_MS || verifiedAt - now > MAX_FUTURE_MS) return invalid;
    if (computedAt - now > MAX_FUTURE_MS) return invalid;
    if (r.day !== new Date(now).toISOString().slice(0, 10)) return invalid;
    // A total price exists only when every run has a known price.
    if ((r.costMicrocents === null) !== r.unknownRuns > 0) return invalid;
    return {
      ok: true,
      receipt: {
        day: r.day,
        provider: r.provider,
        failures: r.failures,
        unknownRuns: r.unknownRuns,
        knownCostMicrocents: r.knownCostMicrocents,
        costMicrocents: r.costMicrocents,
        runs: r.runs,
        verifiedAt: r.verifiedAt,
      },
    };
  } catch {
    return invalid;
  }
}
