# Least-privilege cleanup
- [x] Remove signed-out table and sequence rights from every private table; trim signed-in rights to row access.
- [x] Rewrite the four remaining elevated functions with an empty search path; no API role can call the trigger functions.
- [x] Clear all eight performance notes (five per-row owner checks, three unindexed foreign keys).
- Not exercised: creating a new invited account end to end, because it would add a real account to the live database.
- Not published.

# Database security findings
- [x] Clear the four database security findings (workspace helper, sign-up check, Media & PR reviews) with one idempotent migration; linter reports no security issues.
- [x] Move the sign-up check behind a fail-closed server function; invite-only sign-in unchanged.
- Not published: the live sign-in page already shows invite-only because the old direct check is now refused.

# Permanent release gates and production guards
- [x] Add workspace-private release gates with database enforcement on verified live and revenue producing.
- [x] Add the Release Gates view, quick starts, Daily Execution and Operating Health signals.
- [x] Add the live-database and public-settings guards (build, tests, on demand) and the source-of-truth document.
- [x] Validate: full tests, type check, lint, build, rolled-back database rule and isolation checks, desktop and mobile checks.
- Not published: the live site still serves the previous version until the next publish.

# Revenue Command Center
- [x] Add projects, command records, roadblocks and templates storage with workspace isolation.
- [x] Build /command-center with add/update flows, cards, five views and operating rules; make it the default view.
- [x] Update navigation, brand, noindex metadata, README and architecture docs.
- [x] Add focused tests for summary, daily ranking, project comparison and slugs.
- Tracked `.env` left in place: it is the managed file holding only publishable backend settings the build reads; `.env.*` is now ignored.

# Agent Workspace V0
- [x] Add founder-only signed Sage status card with server-side signature, freshness and schema checks; negative tests pass; real signed report not yet exercised in this draft.
- [x] Update static release checklist and verified Agency Settings link; readers unchanged, 60 focused tests and focused lint passed, automatic preview build passed, isolated desktop/mobile layout and keyboard-link checks passed without production requests.
- [x] Add owner-click Main prospect review with safe projection and no automatic requests.
- [x] Verify research authorization, nulls, QA exclusions, suppression and transport: 31 new tests (60 focused tests total), focused lint and automatic preview compilation passed; signed-out redirect and isolated desktop/mobile keyboard click states passed without production calls.
- Research pilot live verification is blocked by the unissued dedicated Main research key and required explicit founder/Main configuration; no authenticated real-data review was attempted.
- [x] Add founder-only operating evidence, strict safe projection, bounded reads and truthful unavailable states.
- [x] Run security tests, focused lint and authenticated desktop/mobile fail-closed preview checks without live operations or publishing.
- [x] Add read-only setup console and navigation using existing sign-in protection.
- [x] Withhold campaign data pending founder-only server authorization.
- [x] Run focused tests, lint, signed-out guard and isolated desktop/mobile rendering checks; never publish or perform live operations.
- Evidence API PR #255 and owner-only key panel PR #257 are verified released November 21, 2026. Founder HQ private settings remain unconfigured; actual Main evidence/read pilot remains unverified and durable request-run-approval-stop flow is not built.
- [x] Correct the operator roadmap to isolated Sage, five explicitly unverified V1 milestones and parallel future capabilities; 29 focused tests, focused lint and automatic preview build passed; isolated desktop/mobile layout and keyboard checks passed without evidence requests.
- Pilot execution requires an isolated tenant-bound Sage worker, not Boost-wide MCP; campaign embedding remains blocked by founder-only server authorization.

# Email Connections foundation
- [x] Verify applied configuration schema and repair inherited permissions without duplicating the foundation migration.
- [x] Finish authenticated Email Connections administration, navigation and blocked mailbox controls.
- [x] Document secure mailbox adapter, incremental ingestion, approval and export contracts.
- [x] Run regression, tenant-isolation and authenticated preview checks; do not publish.
- Repository-wide lint: blocked by preexisting formatting errors in unrelated modules; changed email files pass lint.
- Live mailbox access: intentionally blocked until a vetted worker and credential vault pass the documented security gates.