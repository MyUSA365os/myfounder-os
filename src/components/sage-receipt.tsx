import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { getSageReceiptAvailability, verifySageReceiptProof } from "@/lib/sage-receipt.functions";
import {
  sageReceiptProofFromMessage,
  sageReceiptUrl,
  sageReceiptUsd,
} from "@/lib/sage-receipt.display";
import { evidenceDate } from "@/lib/workspace-evidence.display";

const PROVIDER_LABEL = {
  idle: "Idle",
  verified: "Verified",
  incomplete: "Incomplete",
} as const;

export function SageReceiptCard() {
  const { user } = useAuth();
  const fetchAvailability = useServerFn(getSageReceiptAvailability);
  const verifyProof = useServerFn(verifySageReceiptProof);
  const [pasted, setPasted] = useState("");
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const stopListening = useRef<(() => void) | null>(null);

  const availability = useQuery({
    queryKey: ["sage-receipt-availability", user?.id],
    queryFn: () => fetchAvailability(),
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: false,
    gcTime: 0,
  });
  const verification = useMutation({
    mutationFn: (proof: string) => verifyProof({ data: proof }),
    retry: false,
    gcTime: 0,
  });

  useEffect(() => () => stopListening.current?.(), []);

  if (!user || availability.data?.available !== true) return null;

  function open() {
    stopListening.current?.();
    const opened = window.open(sageReceiptUrl(window.location.origin), "_blank");
    if (!opened) {
      setPopupBlocked(true);
      setWaiting(false);
      return;
    }
    setPopupBlocked(false);
    setWaiting(true);
    const onMessage = (event: MessageEvent) => {
      const proof = sageReceiptProofFromMessage(event, opened);
      if (proof === null) return;
      stop();
      verification.mutate(proof);
    };
    const stop = () => {
      window.removeEventListener("message", onMessage);
      stopListening.current = null;
      setWaiting(false);
    };
    stopListening.current = stop;
    window.addEventListener("message", onMessage);
  }

  function submitPasted(event: React.FormEvent) {
    event.preventDefault();
    const proof = pasted.trim();
    if (!proof) return;
    setPasted("");
    verification.mutate(proof);
  }

  const result = verification.data;
  return (
    <section aria-labelledby="sage-receipt" className="space-y-4 border-t border-border pt-6">
      <h2 id="sage-receipt" className="flex items-center gap-2 text-lg font-semibold">
        <ShieldCheck className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        Signed Sage status
      </h2>
      <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
        Founder-only · signed report from the isolated staging verification, separate from Main. The
        report is checked on the server and is not saved.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" onClick={open}>
          Open signed verification
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only"> (opens in a new tab)</span>
        </Button>
        {waiting && (
          <span className="text-xs text-muted-foreground">Waiting for the signed report…</span>
        )}
      </div>
      {popupBlocked && (
        <p className="text-sm text-muted-foreground">
          The new tab was blocked. Allow pop-ups for this page, or paste the signed report below.
        </p>
      )}
      <form onSubmit={submitPasted} className="max-w-3xl space-y-2">
        <label htmlFor="sage-receipt-paste" className="text-xs font-medium">
          Or paste the signed report
        </label>
        <textarea
          id="sage-receipt-paste"
          value={pasted}
          onChange={(event) => setPasted(event.target.value)}
          maxLength={2048}
          rows={3}
          autoComplete="off"
          spellCheck={false}
          className="block w-full rounded-md border border-input bg-background p-2 font-mono text-xs break-all"
        />
        <Button type="submit" variant="outline" size="sm" disabled={!pasted.trim()}>
          Check pasted report
        </Button>
      </form>
      <div role="status" aria-live="polite">
        {verification.isPending ? (
          <p className="text-sm text-muted-foreground">Checking the signed report…</p>
        ) : verification.isError ? (
          <p className="text-sm text-muted-foreground">
            {verification.error.message.includes("ACCESS_DENIED")
              ? "Access denied. Explicit founder authorization is required."
              : "The report could not be checked right now."}
          </p>
        ) : !result ? (
          <p className="text-sm text-muted-foreground">No signed report checked yet.</p>
        ) : !result.ok ? (
          <p className="text-sm font-medium">
            Report rejected. It is not validly signed, is out of date, or is incomplete. Nothing is
            shown.
          </p>
        ) : (
          <dl className="grid gap-3 rounded-md border border-border bg-card p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Verified day (UTC)</dt>
              <dd className="font-medium">{result.receipt.day}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Known cost (USD)</dt>
              <dd className="font-medium tabular-nums">
                {sageReceiptUsd(result.receipt.knownCostMicrocents)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Total cost (USD)</dt>
              <dd className="font-medium tabular-nums">
                {result.receipt.costMicrocents === null
                  ? "Unknown · some prices missing"
                  : sageReceiptUsd(result.receipt.costMicrocents)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Failures</dt>
              <dd className="font-medium tabular-nums">{result.receipt.failures}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Runs with unknown price</dt>
              <dd className="font-medium tabular-nums">
                {result.receipt.unknownRuns} of {result.receipt.runs} runs
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Supplier status (staging, not Main)</dt>
              <dd className="font-medium">{PROVIDER_LABEL[result.receipt.provider]}</dd>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-xs text-muted-foreground">Signature and all five checks</dt>
              <dd className="text-xs">Passed · signed {evidenceDate(result.receipt.verifiedAt)}</dd>
            </div>
          </dl>
        )}
      </div>
    </section>
  );
}
