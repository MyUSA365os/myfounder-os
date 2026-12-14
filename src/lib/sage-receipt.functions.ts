import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sageReceiptAvailability, verifySageReceipt } from "./sage-receipt.server";

export const getSageReceiptAvailability = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    return sageReceiptAvailability(context.userId, {
      ownerUid: process.env["FOUNDER_HQ_OWNER_UID"],
    });
  });

export const verifySageReceiptProof = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.string().min(1).max(2048).parse(input))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return verifySageReceipt(context.userId, data, {
      ownerUid: process.env["FOUNDER_HQ_OWNER_UID"],
    });
  });
