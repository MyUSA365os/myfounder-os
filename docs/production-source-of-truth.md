# Production source of truth and release checklist

This document is the permanent record of which database Founder HQ (MyUSA AI 1st OS) runs on,
what may be tracked in the repository, and what must be checked before every release.
The rules below are enforced by `scripts/production-guards.ts`.

## 1. The one live database

| Item                                     | Value                                                                                                                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live Founder HQ database (Lovable Cloud) | `soaynthebdhayrsqfggs`                                                                                                                                                |
| Live app                                 | `https://hq.myusalocal.com`                                                                                                                                           |
| Allowed backend addresses                | `https://soaynthebdhayrsqfggs.supabase.co` and `https://c--fd853c37-1624-4eb0-aa7d-2f8f23a6565d-prod.lovable.cloud` (the Lovable Cloud address for the same database) |
| Where it is set                          | tracked `.env` (`VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_URL`, and the non-`VITE_` twins) and `supabase/config.toml` (`project_id`)                                 |

One instance serves both the preview and the live app. Every migration in `drizzle/migrations`
is applied to this database through the Lovable migration workflow. There is no second target.

## 2. The legacy copy

| Item                | Value                                                          |
| ------------------- | -------------------------------------------------------------- |
| Ref                 | `aodwtpdajycdkeyoitmj`                                         |
| Label               | **LEGACY, DO NOT USE, NO DELETION**                            |
| What it is          | A paid legacy/test copy holding older demo data                |
| Why it still exists | It cannot be paused without downgrading its whole organization |

Rules:

- Never point the app, a migration, a script or a tool at it.
- Never read from it to answer a question about the business. Its data is old demo data.
- Do not delete, pause, migrate or alter it. Leave it exactly as it is.
- Its ref may appear only in this document, other documentation, and the guard and its test.
  Anywhere else, the build and the tests fail.

## 3. Public settings versus secrets

The tracked `.env` is needed by the managed build. It holds **publishable frontend settings only**.

Why these are not secrets: the backend address, the project id and the publishable key are sent to
every visitor's browser inside the app itself. Anyone can read them from the live site. They grant
nothing on their own: every table is protected by row-level rules that require a signed-in workspace
owner, and signed-out access to Command Center and release gate records is revoked outright.
A publishable key identifies the project; it does not authorize anything.

Allowlist (the only keys the tracked `.env` may hold):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_SUPABASE_PROJECT_ID`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_PROJECT_ID`

The publishable key must be a publishable client key (`sb_publishable_…`) or an anon-role token.

What must never be committed, in any file:

- Service role or secret backend keys (`sb_secret_…`, any `service_role` token)
- Database passwords or connection strings that contain one
- Backend management or access tokens
- Private keys of any kind (`-----BEGIN … PRIVATE KEY-----`, `.pem`, `.p12`, SSH keys)
- OpenRouter, Anthropic, OpenAI or other AI provider keys
- uGotLeads keys (`UGOTLEADS_WORKSPACE_READONLY_KEY`, `UGOTLEADS_SAGE_RESEARCH_READONLY_KEY`)
  and `FOUNDER_HQ_OWNER_UID`
- GitHub, AWS, Stripe or any other server credential
- Any `.env.*` file other than `.env.example` (they are ignored by `.gitignore`), and `.dev.vars`

Server secrets live only in the project's private secrets. `.env.example` lists names with no values.
Never paste a key into chat or Boost.space.

## 4. Automated guards

`scripts/production-guards.ts` fails when:

1. The legacy ref appears in any runtime source or config file.
2. The project id or backend address in `.env`, `supabase/config.toml` or the build environment
   does not match the live database.
3. The tracked `.env` holds a key that is not on the allowlist, or its client key is not publishable.
4. Any tracked file contains a server secret (patterns listed above) or assigns a value to a server
   secret name.
5. A local environment or key file is tracked, or `.gitignore` stops ignoring `.env.*`.

It runs in three places:

- **Every build**: a build plugin in `vite.config.ts` stops the build with the list of problems.
- **The test suite**: `bun test` (`scripts/production-guards.test.ts`, with passing and failing cases).
- **On demand**: `bun run guard`.

Messages name the file and the kind of problem. They never repeat a key value.

## 5. Release checklist

Before publishing:

1. `bun run guard` passes.
2. `bun test` passes.
3. Type check and build pass.
4. Any new table has row-level rules scoped to the signed-in owner's workspace and no signed-out access.
   Signed-out rights are revoked in the same migration, and the database linter reports no findings.
5. Work with legal, compliance, contract, privacy, security, financial or platform policy sensitivity
   has a release gate linked to its command record. A linked record cannot become verified live or
   revenue producing until every linked gate is approved and current, or waived, with evidence.
   AI classifies, prepares and recommends; the required authority named on the gate decides.
6. Verified live is recorded only with evidence.
7. White-label: no builder branding on the published site.

After publishing:

1. Confirm the published commit matches the intended commit.
2. Sign in on `https://hq.myusalocal.com/command-center` and confirm the workspace loads.
3. Confirm a signed-out visit goes to the sign-in page and shows no records.
