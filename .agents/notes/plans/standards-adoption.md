# Standards adoption — plan for Patrik review

Status: plan only (Patrik 2026-12-28 14:07 CET: Dockflow is the
ultimate-app target, standards "basically" yes, exact meaning first,
plan for later review/approval). Nothing in this plan is implemented
until Patrik approves it slice by slice. Life/school context import
and frozen/`private-agents` repos stay untouched.

## What each standard means, exactly

### 1. OLED grayscale / no-purple

- Meaning: the Dockflow profile's default dark theme uses true-black
  surfaces (`#000` family) with neutral grayscale elevation steps, and
  its default accent palette contains no purple/violet hues.
- Scope: a **profile default**, expressed as theme-variable values in
  the Dockflow resourcepack. Other profiles (VS Code, macOS, Windows,
  Claude, ChatGPT, Zed) keep their own palettes, purple included where
  the original uses it. Users can override every value in Appearance.
- Cost: one theme-value pass + contrast verification per surface step;
  grayscale elevation needs border/shadow discipline so panels stay
  separable on true black.
- Gate: contrast pairs pass on the grayscale ramp; a theme-drift check
  asserts the Dockflow pack's default accent hues stay outside the
  purple band. The gate reads pack data, never profile names in code.

### 2. Mobile-first one-tree

- Meaning: one component tree serves every viewport. Layout adapts by
  container/viewport queries and the shell-layout system (regions
  hide/collapse, sidebars become overlays, tab bars scroll) instead of
  a separate mobile component tree or `isMobile` branches.
- Scope: shell chrome first (titlebar, sidebar, status bar, omnibar),
  then panel sidebars. Desktop density and power stay; small viewports
  lose chrome, never capability — every action stays reachable through
  omnibar/account submenu.
- Cost: per-surface responsive audit; touch targets ≥44px on coarse
  pointers via the density token, not per-component sizes.
- Gate: headless geometry probe at phone/tablet/desktop widths per
  profile; no horizontal overflow, no unreachable primary action.

### 3. Event ledger

- Meaning: state changes that matter leave an append-only record:
  who/what acted, action, target, before/after summary, timestamp,
  correlation id. The ledger is the audit trail and the source for
  activity/history surfaces; current state stays in its own tables.
- Scope: **where history matters** — auth/security events, sharing and
  role changes, deletes/trash, imports/exports, agent/MCP write
  actions, settings changes. High-frequency ephemeral state (cursor,
  scroll, playback position, presence) stays out.
- Mechanism: the `audit_events` + `outbox_events` foundation (TODO
  row 116) — same-transaction write, `pg_notify` poke, relay delivers
  to subscribers. No global event sourcing: tables remain the truth,
  the ledger records that a change happened.
- Cost: one writer call per covered mutation; retention policy per
  event class (security long, settings short).
- Gate: covered mutations fail closed when the ledger write fails;
  integration test proves rollback leaves no ledger row.

### 4. Fail-closed

- Meaning: when a check cannot run or input cannot be validated, the
  operation refuses with a named, actionable error. Nothing degrades
  to a permissive default, a silent empty result, or a faked success.
- Scope: auth/session, host access, RLS principal, decoder/tool
  availability, import parsing, update verification, agent/MCP write
  classification. Already the house style in slices (owner host
  access, DWG/image decoders, workspace RLS, Tauri CSP).
- Cost: error copy for every refusal path; tests for the refusal, not
  only the success.
- Gate: audit list of permissive fallbacks (`?? true`, catch-and-
  continue, default-allow) shrinks to zero in server code; each removal
  lands with its refusal test.

### 5. Provenance

- Meaning: every artefact Dockflow shows or stores can answer "where
  did this come from": source (user, import, agent, sync, generated),
  actor, timestamp, and the input it derived from where applicable.
- Scope: files/imports (origin path or URL, importer version),
  agent/MCP actions (agent identity + tool + approval state),
  generated media (model/provider + prompt reference), shared items
  (sharer + grant). Displayed in properties/inspector surfaces and
  carried in exports where the format allows.
- Mechanism: provenance columns on node/file-version rows (DB slices
  6/8) + ledger correlation ids; one shared `Provenance` type in lib.
- Cost: schema fields + writer discipline; backfill marks existing
  rows `source: legacy` honestly instead of inventing origins.
- Gate: new write paths without provenance fail their unit test;
  properties surface shows provenance for imported and agent-made
  items.

## Recommended adoption order

1. **Fail-closed audit** (no decisions needed): enumerate permissive
   fallbacks, remove per slice with refusal tests. Pure hardening.
2. **Event ledger wiring**: connect row 116 foundation to the covered
   mutation classes above; activity surface reads the ledger.
3. **Provenance fields**: schema + writers, then properties display.
4. **OLED grayscale Dockflow defaults**: theme-value pass + contrast
   gate; ships as pack data, reversible by user override.
5. **Mobile-first shell pass**: geometry probe widths first (gate),
   then chrome adaptation per region.

Each step is its own PR slice with TODO row, tests and preflight;
steps 1–3 are P0 infra/DB, 4–5 P0 styling/UX under the current
priority rule.

## Decisions for Patrik

- D1: OLED grayscale + no-purple as Dockflow-profile defaults only
  (recommended), or app-wide default for every profile?
- D2: Ledger retention: security events kept indefinitely, settings/
  activity 90 days (recommended), or one retention for all?
- D3: Provenance display: properties/inspector only (recommended),
  or also inline badges on agent/imported items?
- D4: Mobile scope: shell chrome + panel sidebars (recommended), or
  full panel-level responsive redesign in the same programme?
- D5: Fail-closed audit strictness: zero permissive fallbacks in
  server code (recommended), or allowlist with named exceptions?
