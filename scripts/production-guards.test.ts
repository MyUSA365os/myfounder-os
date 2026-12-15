import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  LEGACY_PROJECT_REF,
  LIVE_BACKEND_HOSTS,
  LIVE_PROJECT_REF,
  PUBLIC_ENV_ALLOWLIST,
  checkBackendConfigToml,
  checkEnvExample,
  checkGitignore,
  checkPublicEnv,
  checkTrackedPaths,
  classifyBackendKey,
  runProductionGuards,
  scanForLegacyRef,
  scanForSecrets,
} from "./production-guards";

// Fixtures are assembled at run time so this file never holds a secret-shaped string itself.
const PUBLISHABLE = "sb_" + "publishable_" + "A".repeat(31);
const SECRET = "sb_" + "secret_" + "B".repeat(31);
const jwt = (role: string) =>
  [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
    Buffer.from(JSON.stringify({ iss: "supabase", role })).toString("base64url"),
    "s".repeat(43),
  ].join(".");
const goodEnv = (over: Record<string, string> = {}) =>
  Object.entries({
    SUPABASE_PROJECT_ID: LIVE_PROJECT_REF,
    SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE,
    SUPABASE_URL: `https://${LIVE_BACKEND_HOSTS[1]}`,
    VITE_SUPABASE_PROJECT_ID: LIVE_PROJECT_REF,
    VITE_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE,
    VITE_SUPABASE_URL: `https://${LIVE_BACKEND_HOSTS[0]}`,
    ...over,
  })
    .map(([k, v]) => `${k}="${v}"`)
    .join("\n");

describe("the real project", () => {
  it("passes every production guard", () => {
    expect(runProductionGuards(process.cwd(), process.env)).toEqual([]);
  });
  it("names the live database and never equals the legacy copy", () => {
    expect(LIVE_PROJECT_REF).toBe("soaynthebdhayrsqfggs");
    expect(LEGACY_PROJECT_REF).toBe("aodwtpdajycdkeyoitmj");
    expect(LIVE_BACKEND_HOSTS.some((h) => h.includes(LEGACY_PROJECT_REF))).toBe(false);
  });
});

describe("public settings allowlist", () => {
  it("accepts only the six known public frontend keys", () => {
    expect([...PUBLIC_ENV_ALLOWLIST].sort()).toEqual([
      "SUPABASE_PROJECT_ID",
      "SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_URL",
      "VITE_SUPABASE_PROJECT_ID",
      "VITE_SUPABASE_PUBLISHABLE_KEY",
      "VITE_SUPABASE_URL",
    ]);
    expect(checkPublicEnv(goodEnv())).toEqual([]);
  });
  it.each([
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_DB_PASSWORD",
    "DATABASE_URL",
    "SUPABASE_ACCESS_TOKEN",
    "OPENROUTER_API_KEY",
    "ANTHROPIC_API_KEY",
    "OPENAI_API_KEY",
    "UGOTLEADS_SAGE_RESEARCH_READONLY_KEY",
    "FOUNDER_HQ_OWNER_UID",
    "VITE_ANYTHING_ELSE",
  ])("rejects %s in the tracked .env", (name) => {
    expect(checkPublicEnv(`${goodEnv()}\n${name}="value-value-value"`)).toHaveLength(1);
  });
  it("rejects a legacy or wrong project id and a wrong backend address", () => {
    expect(checkPublicEnv(goodEnv({ VITE_SUPABASE_PROJECT_ID: LEGACY_PROJECT_REF }))).toHaveLength(
      1,
    );
    expect(checkPublicEnv(goodEnv({ SUPABASE_PROJECT_ID: "someotherprojectref00" }))).toHaveLength(
      1,
    );
    expect(
      checkPublicEnv(goodEnv({ VITE_SUPABASE_URL: `https://${LEGACY_PROJECT_REF}.supabase.co` })),
    ).toHaveLength(1);
    expect(
      checkPublicEnv(goodEnv({ SUPABASE_URL: `http://${LIVE_PROJECT_REF}.supabase.co` })),
    ).toHaveLength(1);
    expect(checkPublicEnv(goodEnv({ SUPABASE_URL: "not a url" }))).toHaveLength(1);
  });
  it("rejects a file that is not bound to the live database at all", () => {
    expect(checkPublicEnv("")).toHaveLength(2);
  });
  it("accepts a publishable or anon key and rejects service or secret keys", () => {
    expect(classifyBackendKey(PUBLISHABLE)).toBe("publishable");
    expect(classifyBackendKey(jwt("anon"))).toBe("anon_jwt");
    expect(classifyBackendKey(SECRET)).toBe("secret");
    expect(classifyBackendKey(jwt("service_role"))).toBe("service_role");
    expect(classifyBackendKey("something-else")).toBe("unknown");
    expect(checkPublicEnv(goodEnv({ VITE_SUPABASE_PUBLISHABLE_KEY: jwt("anon") }))).toEqual([]);
    expect(checkPublicEnv(goodEnv({ VITE_SUPABASE_PUBLISHABLE_KEY: SECRET }))).toHaveLength(1);
    expect(checkPublicEnv(goodEnv({ SUPABASE_PUBLISHABLE_KEY: jwt("service_role") }))).toHaveLength(
      1,
    );
    expect(checkPublicEnv(goodEnv({ SUPABASE_PUBLISHABLE_KEY: "plain" }))).toHaveLength(1);
  });
  it("never repeats a key value in its message", () => {
    const message = checkPublicEnv(goodEnv({ VITE_SUPABASE_PUBLISHABLE_KEY: SECRET })).join(" ");
    expect(message).not.toContain(SECRET);
  });
  it("keeps the example file to names only", () => {
    expect(checkEnvExample("# note\nVITE_SUPABASE_URL=\nVITE_SUPABASE_PROJECT_ID=")).toEqual([]);
    expect(checkEnvExample("VITE_SUPABASE_URL=https://example.test")).toHaveLength(1);
  });
  it("requires .env.* to stay ignored except .env.example", () => {
    expect(checkGitignore("node_modules\n.env.*\n!.env.example\n")).toEqual([]);
    expect(checkGitignore("node_modules\n")).toHaveLength(2);
    expect(checkGitignore(".env.*\n!.env.example\n!.env.*\n")).toHaveLength(1);
  });
  it("rejects tracked local environment and key files", () => {
    expect(checkTrackedPaths([".env", ".env.example", "src/a.ts"])).toEqual([]);
    expect(
      checkTrackedPaths([
        ".env.local",
        ".env.production",
        "app/.env",
        ".dev.vars",
        "certs/server.pem",
        "id_rsa",
      ]),
    ).toHaveLength(6);
  });
});

describe("secret scan", () => {
  it("passes ordinary source, env names without values, and anon tokens", () => {
    expect(scanForSecrets("a.ts", 'const k = process.env["OPENAI_API_KEY"];')).toEqual([]);
    expect(
      scanForSecrets("a.md", "Set UGOTLEADS_WORKSPACE_READONLY_KEY in project secrets."),
    ).toEqual([]);
    expect(scanForSecrets(".env.example", "OPENAI_API_KEY=\nDATABASE_URL=")).toEqual([]);
    expect(scanForSecrets("a.ts", `const t = "${jwt("anon")}";`)).toEqual([]);
    expect(scanForSecrets("a.ts", `const k = "${PUBLISHABLE}";`)).toEqual([]);
    expect(scanForSecrets("a.md", "postgresql://user:<password>@host/db")).toEqual([]);
  });
  it.each([
    ["backend secret key", SECRET],
    ["service_role token", jwt("service_role")],
    ["private key", "-----BEGIN " + "PRIVATE KEY-----"],
    ["RSA private key", "-----BEGIN RSA " + "PRIVATE KEY-----"],
    ["management token", "sbp" + "_" + "a1b2c3d4".repeat(5)],
    ["Anthropic key", "sk-" + "ant-" + "api03-" + "x".repeat(40)],
    ["OpenRouter key", "sk-" + "or-v1-" + "a1b2c3d4".repeat(8)],
    ["OpenAI key", "sk-" + "proj-" + "y".repeat(48)],
    [
      "database password",
      "postgresql://postgres:" + "hunter2hunter2" + "@db.example.test:5432/postgres",
    ],
    ["service role assignment", "SUPABASE_SERVICE_ROLE_KEY=" + "abcdefgh12345678"],
    ["database url assignment", "DATABASE_URL='" + "anything-at-all-here" + "'"],
    ["provider key assignment", "export OPENAI_API_KEY=" + "abcdefgh12345678"],
  ])("fails on a tracked %s", (_name, text) => {
    const found = scanForSecrets("leak.txt", `line one\n${text}\nline three`);
    expect(found.length).toBeGreaterThan(0);
    expect(found.join(" ")).not.toContain(text);
  });
});

describe("database source of truth", () => {
  it("fails when the legacy ref appears in runtime source or config", () => {
    expect(scanForLegacyRef("src/lib/x.ts", `const ref = "${LEGACY_PROJECT_REF}";`)).toHaveLength(
      1,
    );
    expect(
      scanForLegacyRef("supabase/config.toml", `project_id = "${LEGACY_PROJECT_REF}"`),
    ).toHaveLength(1);
    expect(scanForLegacyRef("src/lib/x.ts", `const ref = "${LIVE_PROJECT_REF}";`)).toEqual([]);
  });
  it("allows the legacy ref only in the guard and the documentation", () => {
    expect(scanForLegacyRef("docs/production-source-of-truth.md", LEGACY_PROJECT_REF)).toEqual([]);
    expect(scanForLegacyRef("docs/other.md", LEGACY_PROJECT_REF)).toHaveLength(1);
  });
  it("requires backend config to name the live database", () => {
    expect(checkBackendConfigToml(`project_id = "${LIVE_PROJECT_REF}"`)).toEqual([]);
    expect(checkBackendConfigToml(`project_id = "${LEGACY_PROJECT_REF}"`)).toHaveLength(1);
    expect(checkBackendConfigToml("")).toHaveLength(1);
  });
});

describe("whole-project run", () => {
  let dir = "";
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });
  const project = (files: Record<string, string>) => {
    dir = mkdtempSync(join(tmpdir(), "hq-guard-"));
    const base: Record<string, string> = {
      ".env": goodEnv(),
      ".env.example": "VITE_SUPABASE_URL=\n",
      ".gitignore": ".env.*\n!.env.example\n",
      "supabase/config.toml": `project_id = "${LIVE_PROJECT_REF}"\n`,
      "src/app.ts": "export const ok = true;\n",
      ...files,
    };
    for (const [name, text] of Object.entries(base)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return dir;
  };

  it("passes a clean project", () => {
    expect(runProductionGuards(project({}))).toEqual([]);
  });
  it("fails when a source file names the legacy database", () => {
    const problems = runProductionGuards(
      project({ "src/db.ts": `export const ref = "${LEGACY_PROJECT_REF}";` }),
    );
    expect(problems).toEqual([expect.stringContaining("src/db.ts")]);
  });
  it("fails when a secret is added to .env or a secret file is tracked", () => {
    const withSecret = runProductionGuards(
      project({ ".env": `${goodEnv()}\nSUPABASE_SERVICE_ROLE_KEY="${jwt("service_role")}"` }),
    );
    expect(withSecret).toHaveLength(1);
    expect(runProductionGuards(project({ ".env.production": "X=1" }))).toHaveLength(1);
    expect(
      runProductionGuards(project({ "src/keys.ts": `export const k = "${SECRET}";` })),
    ).toHaveLength(1);
  });
  it("fails when the build environment points at another project", () => {
    expect(
      runProductionGuards(project({}), { VITE_SUPABASE_PROJECT_ID: LEGACY_PROJECT_REF }),
    ).toHaveLength(1);
    expect(
      runProductionGuards(project({}), { VITE_SUPABASE_PROJECT_ID: LIVE_PROJECT_REF }),
    ).toEqual([]);
  });
  it("fails when the public settings file is missing", () => {
    const root = project({});
    rmSync(join(root, ".env"));
    expect(runProductionGuards(root)).toEqual([expect.stringContaining(".env")]);
  });
});
