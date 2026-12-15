// Permanent production guards for Founder HQ. Run by the test suite, by `bun run guard`
// and at the start of every build (see vite.config.ts). Explained in docs/production-source-of-truth.md.
//
// Guard 1: the app is bound to the one live database, never the legacy copy.
// Guard 2: only known public frontend settings are tracked; no server secret is ever tracked.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";

/** The one live Founder HQ database (Lovable Cloud). */
export const LIVE_PROJECT_REF = "soaynthebdhayrsqfggs";
/** LEGACY, DO NOT USE, NO DELETION. Older demo data. Must never appear in runtime source or config. */
export const LEGACY_PROJECT_REF = "aodwtpdajycdkeyoitmj";
/** The only backend addresses the build may point at. Both resolve to the live database. */
export const LIVE_BACKEND_HOSTS: readonly string[] = [
  `${LIVE_PROJECT_REF}.supabase.co`,
  "c--fd853c37-1624-4eb0-aa7d-2f8f23a6565d-prod.lovable.cloud",
];
/** The only keys the tracked .env may hold. All are public frontend settings. */
export const PUBLIC_ENV_ALLOWLIST: readonly string[] = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_PROJECT_ID",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_PROJECT_ID",
];
/** Files that name the legacy ref on purpose: this guard, its test and the documentation. */
export const LEGACY_REF_ALLOWED_FILES: readonly string[] = [
  "scripts/production-guards.ts",
  "scripts/production-guards.test.ts",
  "docs/production-source-of-truth.md",
  "ARCHITECTURE.md",
  "README.md",
  "AGENTS.md",
  "roadmap.md",
];

export type EnvEntry = { key: string; value: string };

export function parseEnv(text: string): EnvEntry[] {
  const entries: EnvEntry[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) {
      entries.push({ key: line, value: "" });
      continue;
    }
    const value = (match[2] ?? "").trim().replace(/^(['"])(.*)\1$/, "$2");
    entries.push({ key: match[1] ?? "", value });
  }
  return entries;
}

function jwtRole(value: string): string | null {
  const parts = value.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const payload: unknown = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (payload && typeof payload === "object" && "role" in payload) {
      const role = (payload as { role: unknown }).role;
      return typeof role === "string" ? role : null;
    }
    return null;
  } catch {
    return null;
  }
}

export type KeyKind = "publishable" | "anon_jwt" | "secret" | "service_role" | "unknown";

/** A client key is safe only when it is a publishable key or an anon-role token. */
export function classifyBackendKey(value: string): KeyKind {
  if (/^sb_secret_/.test(value)) return "secret";
  if (/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(value)) return "publishable";
  const role = jwtRole(value);
  if (role === "anon") return "anon_jwt";
  if (role === "service_role" || role === "supabase_admin") return "service_role";
  return "unknown";
}

/** Checks the tracked .env: allowlisted public keys only, bound to the live database. */
export function checkPublicEnv(text: string, file = ".env"): string[] {
  const problems: string[] = [];
  const entries = parseEnv(text);
  for (const { key, value } of entries) {
    if (!PUBLIC_ENV_ALLOWLIST.includes(key)) {
      problems.push(
        `${file}: "${key}" is not on the public settings allowlist and must not be tracked.`,
      );
      continue;
    }
    if (key.endsWith("PROJECT_ID") && value !== LIVE_PROJECT_REF) {
      problems.push(`${file}: ${key} does not match the live database ${LIVE_PROJECT_REF}.`);
    }
    if (key.endsWith("SUPABASE_URL")) {
      let host = "";
      let secure = false;
      try {
        const url = new URL(value);
        host = url.host;
        secure = url.protocol === "https:" && !url.username && !url.password;
      } catch {
        host = "";
      }
      if (!secure || !LIVE_BACKEND_HOSTS.includes(host)) {
        problems.push(`${file}: ${key} does not point at the live database ${LIVE_PROJECT_REF}.`);
      }
    }
    if (key.endsWith("PUBLISHABLE_KEY")) {
      const kind = classifyBackendKey(value);
      if (kind !== "publishable" && kind !== "anon_jwt") {
        problems.push(
          `${file}: ${key} is not a publishable client key (found: ${kind}). A service or secret key must never be tracked.`,
        );
      }
    }
  }
  for (const required of ["VITE_SUPABASE_URL", "VITE_SUPABASE_PROJECT_ID"]) {
    if (!entries.some((e) => e.key === required)) {
      problems.push(
        `${file}: ${required} is missing, so the build is not bound to the live database.`,
      );
    }
  }
  return problems;
}

/** .env.example lists names only. */
export function checkEnvExample(text: string, file = ".env.example"): string[] {
  return parseEnv(text)
    .filter((e) => e.value !== "")
    .map((e) => `${file}: "${e.key}" has a value. The example file lists names only.`);
}

export function checkGitignore(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const problems: string[] = [];
  if (!lines.includes(".env.*")) problems.push(".gitignore: must ignore .env.*");
  if (!lines.includes("!.env.example")) problems.push(".gitignore: must keep !.env.example");
  if (lines.includes("!.env.*")) problems.push(".gitignore: must not un-ignore .env.*");
  return problems;
}

/** Tracked file names that are never allowed. */
export function checkTrackedPaths(paths: readonly string[]): string[] {
  const problems: string[] = [];
  for (const path of paths) {
    const name = basename(path);
    if (/^\.env(\..+)?$/.test(name) && path !== ".env" && path !== ".env.example") {
      problems.push(
        `${path}: environment files other than .env and .env.example must not be tracked.`,
      );
    }
    if (
      name === ".dev.vars" ||
      /\.(pem|p12|pfx|keystore)$/i.test(name) ||
      /^id_(rsa|ed25519|ecdsa)$/.test(name)
    ) {
      problems.push(`${path}: private key or local secret files must not be tracked.`);
    }
  }
  return problems;
}

const SECRET_PATTERNS: { name: string; pattern: RegExp }[] = [
  { name: "backend secret key", pattern: /sb_secret_[A-Za-z0-9_-]{16,}/ },
  { name: "backend management token", pattern: /sbp_[a-f0-9]{32,}/ },
  { name: "private key block", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "Anthropic key", pattern: /sk-ant-[A-Za-z0-9_-]{24,}/ },
  { name: "OpenRouter key", pattern: /sk-or-v1-[A-Za-z0-9]{32,}/ },
  { name: "OpenAI key", pattern: /sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{40,}/ },
  {
    name: "GitHub token",
    pattern: /(?:ghp|gho|ghs|ghu)_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,}/,
  },
  { name: "AWS access key", pattern: /AKIA[0-9A-Z]{16}/ },
  { name: "Stripe live secret key", pattern: /(?:sk|rk)_live_[A-Za-z0-9]{20,}/ },
  {
    name: "database password in a connection string",
    pattern: /postgres(?:ql)?:\/\/[^\s:/@]+:[^\s@<>${}*]{6,}@/,
  },
];
const SECRET_NAME =
  /^(?:export\s+)?([A-Z0-9_]*(?:SERVICE_ROLE|SECRET|PASSWORD|PRIVATE_KEY|ACCESS_TOKEN|API_KEY|READONLY_KEY|DATABASE_URL|DB_URL|JWT_SECRET)[A-Z0-9_]*)\s*=\s*["']?([^\s"'#]+)/;
const JWT = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

/** Finds server secrets in one tracked file. Reports what kind, never the value. */
export function scanForSecrets(path: string, text: string): string[] {
  const problems: string[] = [];
  for (const { name, pattern } of SECRET_PATTERNS) {
    if (pattern.test(text)) problems.push(`${path}: contains a ${name}.`);
  }
  for (const token of text.match(JWT) ?? []) {
    const kind = classifyBackendKey(token);
    if (kind === "service_role") problems.push(`${path}: contains a service_role token.`);
  }
  for (const line of text.split(/\r?\n/)) {
    const match = SECRET_NAME.exec(line.trim());
    const value = match?.[2] ?? "";
    if (
      match &&
      value.length >= 8 &&
      !/^(?:process\.|import\.|\$|<|your|xxx|changeme|example)/i.test(value)
    ) {
      problems.push(`${path}: assigns a value to the server secret name ${match[1]}.`);
    }
  }
  return problems;
}

export function scanForLegacyRef(path: string, text: string): string[] {
  if (LEGACY_REF_ALLOWED_FILES.includes(path)) return [];
  return text.includes(LEGACY_PROJECT_REF)
    ? [`${path}: names the LEGACY database ${LEGACY_PROJECT_REF}. Do not use it.`]
    : [];
}

export function checkBackendConfigToml(text: string, file = "supabase/config.toml"): string[] {
  const match = /^\s*project_id\s*=\s*"([^"]*)"/m.exec(text);
  return match?.[1] === LIVE_PROJECT_REF
    ? []
    : [`${file}: project_id does not match the live database ${LIVE_PROJECT_REF}.`];
}

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".jj",
  "dist",
  "dist-ssr",
  ".output",
  ".vinxi",
  ".nitro",
  ".tanstack",
  ".wrangler",
  ".oj-cache",
  ".lovable",
]);
const BINARY =
  /\.(png|jpe?g|gif|webp|avif|ico|svgz|woff2?|ttf|otf|eot|pdf|zip|gz|mp4|webm|mp3|wasm)$/i;

function walk(root: string, dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) walk(root, full, out);
    else if (info.isFile()) out.push(relative(root, full).split(sep).join("/"));
  }
}

/** Tracked files when git is available, otherwise every project file outside build folders. */
export function listProjectFiles(root: string): string[] {
  try {
    const out = execFileSync(
      "git",
      ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
      {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        maxBuffer: 64 * 1024 * 1024,
      },
    );
    const files = out.split("\0").filter((f) => f && existsSync(join(root, f)));
    if (files.length > 0) return files;
  } catch {
    // git is not available in this environment; fall back to walking the folder.
  }
  const files: string[] = [];
  walk(root, root, files);
  return files;
}

export function runProductionGuards(
  root: string,
  env: Record<string, string | undefined> = {},
): string[] {
  const problems: string[] = [];
  const read = (file: string) =>
    existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : null;

  const dotenv = read(".env");
  if (dotenv === null) problems.push(".env: the tracked public settings file is missing.");
  else problems.push(...checkPublicEnv(dotenv));
  const example = read(".env.example");
  if (example !== null) problems.push(...checkEnvExample(example));
  const ignore = read(".gitignore");
  problems.push(...(ignore === null ? [".gitignore: missing."] : checkGitignore(ignore)));
  const toml = read("supabase/config.toml");
  problems.push(
    ...(toml === null ? ["supabase/config.toml: missing."] : checkBackendConfigToml(toml)),
  );

  for (const key of ["VITE_SUPABASE_PROJECT_ID", "SUPABASE_PROJECT_ID"]) {
    const value = env[key];
    if (value && value !== LIVE_PROJECT_REF) {
      problems.push(
        `build environment: ${key} does not match the live database ${LIVE_PROJECT_REF}.`,
      );
    }
  }

  const files = listProjectFiles(root);
  problems.push(...checkTrackedPaths(files));
  for (const file of files) {
    if (BINARY.test(file)) continue;
    const full = join(root, file);
    if (statSync(full).size > 2 * 1024 * 1024) continue;
    const text = readFileSync(full, "utf8");
    problems.push(...scanForLegacyRef(file, text));
    if (file !== ".env") problems.push(...scanForSecrets(file, text));
  }
  return problems;
}

/** Stops every build that fails a guard. */
export function productionGuardPlugin(root = process.cwd()) {
  return {
    name: "founder-hq-production-guards",
    apply: "build" as const,
    buildStart() {
      const problems = runProductionGuards(root, process.env);
      if (problems.length > 0) {
        throw new Error(
          `Production guard failed (see docs/production-source-of-truth.md):\n- ${problems.join("\n- ")}`,
        );
      }
    },
  };
}

if (process.argv[1] && /production-guards\.ts$/.test(process.argv[1])) {
  const problems = runProductionGuards(process.cwd(), process.env);
  if (problems.length > 0) {
    console.error(`Production guard failed:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log(
    `Production guards passed: live database ${LIVE_PROJECT_REF}, public settings only, no secrets tracked.`,
  );
}
