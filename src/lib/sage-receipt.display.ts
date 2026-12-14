// Pinned verification page. Never derive this from user input or configuration.
export const SAGE_RECEIPT_ORIGIN =
  "https://ugotleads-staging-e7wwc3no4-starrileys-projects.vercel.app";

export function sageReceiptUrl(hqOrigin: string) {
  return `${SAGE_RECEIPT_ORIGIN}/#hq=${encodeURIComponent(hqOrigin)}`;
}

// Returns the proof only for a message from exactly the opened window and the pinned origin.
export function sageReceiptProofFromMessage(
  event: { source: unknown; origin: string; data: unknown },
  opened: unknown,
): string | null {
  if (!opened || event.source !== opened || event.origin !== SAGE_RECEIPT_ORIGIN) return null;
  const data = event.data as { type?: unknown; proof?: unknown } | null;
  if (!data || typeof data !== "object" || data.type !== "sage-receipt") return null;
  return typeof data.proof === "string" ? data.proof : null;
}

export function sageReceiptUsd(units: number) {
  return `$${(units / 100000).toFixed(5)}`;
}
