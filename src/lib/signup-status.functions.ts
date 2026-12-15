import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";

/**
 * Tells the sign-in page whether the first owner account can still be created.
 * The database check is callable only by the server, so signed-out visitors cannot
 * call it directly. Any failure answers "closed": sign-up stays invite-only.
 */
export const getSignupStatus = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "no-store");
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("signup_allowed");
    return { allowed: !error && data === true };
  } catch {
    return { allowed: false };
  }
});
