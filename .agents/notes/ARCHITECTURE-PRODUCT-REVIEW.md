# Dockflow — architecture + product review

- When: 2026-12-27. Review only; no code changes.
- Scope: architecture risks, product gaps, tech-debt priorities, roadmap
  sequencing, kill/merge candidates. Separate from the code review and
  from `.agents/notes/AUDIT.md` (requirements audit).
- Sources: `.agents/PRD.md`, `.agents/notes/adr/` (22), `AGENTS.md`, `.agents/notes/parity/`
  (2,239 boxes, 0 checked), `.agents/notes/AUDIT.md`, `.agents/notes/CODE-QUALITY.md`,
  `src/server|lib|store|panels`, `ops/`, `apps/native/`, git history.
- Caveat: tree was moving under parallel agents during the review
  (~125 dirty files, no remote/tags at check time); some audit items
  already mitigated in the working tree. Counts will drift.

## Verdict

Dockflow is a very good *shell* with 12 uneven apps inside it, built in
one day. The shell (Dockview, omnibar contributions, unified chrome,
spacing token, clipboard, keybinding registry, shell edit mode) and two
ideas — keychain→browser autofill/virtual passkeys, and Percy in the
sidebar — are genuinely differentiated. The apps are each 30–70% of the
dedicated tool, three headlines fail first contact (Chat: no provider
key; GitHub: device login; Browser: example.com 502), and integration
between panels barely compounds: cross-panel calls are almost exclusively
`openFile`/`openPanel`.

It is **over-engineered** in customisation (125+ theme vars, 70 settings,
18 shell elements, five contribution systems, 561 vendor components,
2,239 parity boxes, 22 ADRs) and **under-engineered** in the boring
load-bearing things: backup, tests, release discipline, dependency
pinning, sync correctness.

The ambition to drop: "parity with VS Code + TablePlus + 1Password +
Office" guarantees permanent 40%-of-everything. The ambition to keep:
**"Patrik never alt-tabs"** — one window, Percy inside, the daily loop
(edit → diff → commit → PR → agent review) compounding. Roadmap centre
of gravity should move from widening (Sheet/Slide/parity) to compounding
(context bus, PR loop, setup state, backup).

For one user on a tailnet-only VM, "scaling" risk is theoretical. The
real architecture risks are data loss, auth = host RCE, silent sync
overwrite, no production deployment artifact, and decisions
Sheet/Slide/parity will lock in.

## P0 — before any new feature

### 1. Commit + off-VM backup of repo *and* data — Effort S–M · Impact critical

All of `.agents/notes/`, CI, `verify.ts` untracked at review time; no git remote,
no tags; `.postgres-data/` (accounts, keychain ciphertext, clipboard,
chat, browser history, settings, layouts, encrypted credentials) is a
single gitignored copy run by a **beta** `embedded-postgres`, hardcoded
credentials, no `pg_dump`/WAL/snapshot/restore anywhere. Keychain
ciphertext loss is unrecoverable by design. `ensure-stack.sh` heals
processes, not data.

Do: commit in reviewable slices, tag `v0.1.0`, private GitHub remote
(needs Patrik's instruction — highest-value open question; also
activates CI) or at minimum `git bundle` to the Mac. Nightly `pg_dump`
off-VM with rotation + a *tested* restore in `verify`; pre-migration
dump; visible last-backup status (statusbar/account menu); one-click
export-all. This also completes the keychain trust story: "data
everywhere" currently means two places, neither backed up.

### 2. Security: authenticated session = host RCE — Effort S–M · Impact critical (conditional)

A session grants terminal PTY (cwd repo root), ACP spawn, file CRUD, git
push, DB console, browser proxy. Better Auth email/password has no
`disableSignUp`, no verification, no rate-limit config, no 2FA. Only
localhost binding + tunnel/tailnet stands between internet and RCE —
fine today, fatal on any exposure change (public deploy, shared
tailnet, Tauri remote, companion extension).

Do: owner-only sign-up by default (allowlist env / seed owner), rate
limiting, startup assertion refusing non-loopback bind while sign-up is
open, "exposure change = security review" rule in AGENTS.md. Fix AUDIT
security 1–6 in the same pass (symlink `.env` bypass, unfiltered
`git.diff`, PTY full `process.env`, PDF-proxy SSRF, browser SSRF
IPv6/TOCTOU, Database panel enumerating `user`/`session`/
`keychain_vaults`) — these are trust-killers if real passwords enter
the keychain. Longer term: passkey step-up for terminal/ACP/
keychain-export (the virtual authenticator expertise already exists).

### 3. Sync: whole-blob last-writer-wins silently destroys edits — Effort M · Impact high

Settings/layout are opaque jsonb blobs, unconditional upserts, no
version/CAS; reconciliation compares client clock vs server timestamp
(skew picks wrong winner); debounced saves swallow errors
(`.catch(() => {})`) with no retry/outbox; localStorage keys are global,
not per-user — account switching leaks the previous account's
settings/layout into the next. Two tabs/devices = silent loss. This
pattern will be copy-pasted into Sheet/Slide/Document if not fixed now.

Do: `version` + `baseVersion` CAS (409 → re-fetch/merge), per-key merge
for settings, layout conflict surfaces a toast, localStorage namespaced
by userId, durable outbox with retry. Decide the conflict model once,
in an ADR, before Sheet/Slide adopt it. Keep a small ring of prior
settings/layout versions as cheap insurance.

### 4. There is no production deployment — dev server *is* production — Effort M · Impact high

Rsbuild dev proxies `/api`; Bun API serves no static files, so `dist/`
has no server. No Dockerfile (compose is Postgres-only), no committed
Drizzle migrations (`db:push` against the only copy of the data — see
#1), hardcoded binds/`cwd` workspace/tool paths/proxy env.

Do: Bun serves `dist/` in prod (one process, one port, same-origin —
also unblocks Tauri), committed migrations run on boot, host
assumptions into documented env config, `ops/deploy.md` runbook.

### 5. Unbreak the three dead headlines + setup state — Effort M · Impact high

GitHub device login, Browser example.com, Chat provider-key flow (hide
placeholder models until keyed; empty state *is* the setup step with
live health check). Ctrl+K typing into the terminal (Enter executes) is
safety, not UX. Then re-run the audit on a quiet tree — `[churn?]`
findings are currently unverifiable.

Product half: there is no onboarding and shouldn't be a tour — but the
setup state machine is invisible. First run is an empty main area while
four blockers hide in four panels (sign-in, GitHub login, LiteLLM key,
vault + recovery key). Replace generic `EmptyWorkspace` with a **setup
checklist**: live health per blocker, one click to fix, including
"recovery key saved?" and last-backup. That is onboarding for one user.

### 6. Test floor — Effort 1–2 days · Impact high

4 smoke scripts, zero unit/e2e, no test framework. `verify`'s headless
check is screenshot-non-empty + DOM contains "Dockflow" and *skips
silently* without Chrome/dev-server — CI will go green without rendering
the UI. This is the gate that makes agent-driven development safe;
"verified" currently means a non-empty screenshot.

Do: `bun test` (built-in, zero deps) for keychain crypto, layout
serialize/migrate, settings merge, diagram parse/generate, clipboard
exclusion; server integration tests for authz + path/SSRF guards (one
regression test per security fix); 5–8 Playwright flows (login, palette
focus trap, panel open, document save, browser load); wire knip into
`verify`. Before Sheet adds a formula engine.

## P1 — compounding: make the loop close

### 7. Context bus — Effort L · Impact highest product leverage

What compounds today: keychain→browser autofill/passkeys (protect it),
clipboard sensitive-exclusion, omnibar per-panel modes, unified
sidebar/tab components, parked-request handoffs, Percy bridge. What's
missing is the loop: **no create-PR anywhere**, no branch-from-issue,
no PR checks in Source Control, no @file/selection/diff/terminal-error/
DB-result/page → Percy/ACP, chat attachments upload-only, ACP edits
have no review surface tied to Git, terminal output can't be sent
anywhere, global search is files-only, palette vs `LocationSwitcher`
are two competing "go to" surfaces.

Do: "Send to Percy/agent" from editor selection, git diff, terminal
selection, DB result, browser page; @file mentions; **merge Git +
GitHub into one Source Control** with create-PR + PR status; agent
diff-review surface (accept/reject per hunk). Nobody else has Percy in
the sidebar — this is the differentiation, and it makes weaker
individual apps stop mattering.

### 8. Realtime invalidation + durable jobs — Effort M each · Impact high/medium-high

Four transports (terminal/watch WS, ACP SSE, 2 s Percy polling, 30 s
query staleTime), nothing pushes settings/layout/chat/clipboard changes
to other tabs/devices — multi-device shows stale state then
LWW-clobbers it (#3). All async work is in-process timers/spawns; no
job table.

Do: one authenticated event bus on the watch WS (`{topic, entityId,
version}` on mutation → query invalidation); Postgres-backed queue
(`SKIP LOCKED` or pg-boss — discuss dep) for backups, exports, search
indexing, Sheet recalc, Slide rendering. Prerequisite for any
collaboration parity items.

### 9. Single-process latency isolation — Effort M · Impact high

One `Bun.serve` hosts tRPC, WS, SSE, chat streaming, Scramjet proxy
(64 MB buffered bodies), pandoc/Typst/ripgrep/git subprocesses. Not a
throughput problem — a *latency* problem (Patrik's #1 priority): one
big PDF/browser fetch stalls terminal echo. In-memory state (ACP
sessions, GitHub flows, unbounded driver cache) dies on every restart.

Do: worker/subprocess pool with concurrency cap + timeouts for heavy
work; stream browser transport; configure pg pool; persist ACP/GitHub
flow metadata; terminal reattach if terminal becomes primary. Don't
split services.

### 10. Observability — Effort S–M · Impact medium-high

Four console calls in the server; no structured logging, request IDs,
metrics, audit log; `/api/health` checks DB only and sends CORS `*`.
Browser 502 was diagnosed from screenshots. With terminal/ACP/proxy
surfaces, audit trail (who ran what) matters as much as debugging.

Do: structured JSON logger + request/session IDs, audit table for
terminal spawn/ACP tool calls/DB writes/keychain access/git push, deep
health check, sync failures surfaced in UI.

### 11. Command registry as single source + discoverability — Effort L/S · Impact high

Keyboard coverage is lopsided (Browser ~10 commands, Keychain 3,
Files/Git/DB/Chat/Terminal ~none); palette isn't fed by the full
registry. Content-only panels make capabilities invisible until
right-click; omnibar per-panel mode is the best idea and least taught.
11 of 12 panels pinned by default — pinning means nothing.

Do: every action registers once → palette (full corpus: settings,
chats, keychain, diagrams, tables, bookmarks) + menus + keybindings +
omnibar render from it; merge `LocationSwitcher`; `?` shortcuts
overlay; default-pin 5–6, recents for the rest; omnibar placeholders
teach mode + ⌘K; every empty state gets exactly one primary action.
Fix right-click-non-active-tab (silently does the wrong thing).

### 12. Kill / merge / freeze — Effort S–M · Impact medium-high

| Target | Action | Why |
|---|---|---|
| `PdfPanel.tsx` (1,666 lines, unregistered) | Delete | Dead weight every agent reads |
| Hairline 319 + React Bits 242 (16.1 MB) | Delete unused, allowlist + re-add script | Bundle, Tailwind scan, agent context, supply chain (`three`/`gsap`/`matter-js`…) |
| 32 never-imported files, 54 dead exports, orphaned shiki | Delete (after #1, revertable) | Cheap now, expensive after Sheet copies patterns |
| Files tab vs sidebar Files | Merge (sidebar is Files; tab for bulk/search) | Two identical trees on screen |
| Git + GitHub | Merge (see #7) | One workflow; create-PR fell through the crack |
| Palette vs LocationSwitcher | Merge (see #11) | Two corpora, two rankings |
| Chat's three kinds (Percy/ACP/LiteLLM) | Merge presentation, hide unconfigured | Three half-working modes read as broken |
| Shell edit mode, theme vars, settings fields | Freeze dimensions; presets front door | Every new dimension taxes every panel forever |
| Parity checklists as roadmap | Demote to reference; ~50-item weekly-tasks list | 2,239 boxes, 0 checked, measures nothing |

Also: reconcile bundle budgets (AGENTS.md <1.5 MB JS vs PRD/verify
2.6 MB); wire-or-delete `chat.gatewayUrl` (a settings UI that lies once
is distrusted everywhere); remove raw setting keys from Settings UI;
contrast guard in theme editor (125 vars, no WCAG check — also the
accessibility fix).

## P2 — strategic decisions to make explicitly

### 13. ADR-0017 (server processing) needs tiers — Effort S + M–L migration

20 client-processing items found. Moving *interactive rendering*
(pdf.js pages, mermaid preview, diagram drag layout) server-side hurts
the <50 ms budget and kills offline; moving *authoritative* work
(conversion, pdf-lib ops, formula calc, export) is right. Amend into
tiers: (a) authoritative/heavy → server, (b) interactive rendering →
client, (c) zero-knowledge → client. Decide before Sheet's formula
engine — the biggest tier-(a) commitment. For a single-user tailnet
app, literal ADR-0017 is over-engineered.

### 14. Tauri: decide what product it is — Effort S decision / L build

`apps/native/` is stock scaffold (`greet`, `csp: null`, devUrl = Rsbuild);
app assumes same-origin `/api`; Better Auth origins hardcoded to
`127.0.0.1:5173`; Scramjet SW + cookies in WKWebView are historically
painful. Thin client to a remote server (configurable URL, bearer
token, SW/cookie spike) is plausible; bundling Bun + Postgres + LiteLLM
venv + pandoc/Typst/gh as sidecars is XL re-architecture. Write the ADR
now; build last of the platform items. Social-login callbacks pinned to
localhost break under Tauri/tailnet origins — another reason Google
only if Drive/Calendar data is actually wanted, GitHub OAuth app never
(redundant with `gh` flow), Apple never until domain + paid account
exist for other reasons.

### 15. Single-tenant is structural — say so — Effort S (doc) / XL (change)

Per-account rows, but one shared workspace FS, git repo, terminal cwd,
`.env`, LiteLLM keys. PRD says multi-user isn't a goal; auth invites
the assumption. State in PRD/ADR: single-tenant appliance, accounts =
profiles, not an isolation boundary. Proper multi-user is
re-architecture (per-user FS + sandboxing), not a feature. Same honesty
for offline: no app SW, no mutation queue — explicitly accept "online
appliance" or scope read-mostly offline; don't drift panel by panel.

### 16. Session/auth lifecycle — Effort S–M

No explicit session expiry/rotation; trusted-provider auto-linking by
email; broad OAuth scopes (`repo`, `workflow`, Drive/Calendar/Gmail)
stored in DB; WS/SSE auth checked only at connect — logout/expiry
doesn't kill live terminals; `gh` logout local-only, no revocation;
AES key management/rotation implicit in `.env`. Pin lifetimes,
re-validate on WS heartbeat, narrow scopes, document key management.
Add CSP/security headers (absent; Tauri `csp: null`) — keychain crypto
shares an origin with proxied-page bridges; one XSS = vault compromise.

### 17. Parity programme: sequence by usage, not ribbon order — Effort varies

- **Document verification first** (1–2 days): flip 32 known candidates,
  verify a prioritised subset of 789. Validates the parity *process*
  before betting Sheet/Slide on it. If verifying is unbearable, that's
  vital information before 1,450 more boxes.
- **Sheet only if xlsx is weekly** (XL, Univer if so, after Patrik's
  dep discussion). Read/preview/convert sheet is M and covers 80% of
  "someone sent me a spreadsheet." Before Slide, not parallel.
- **Slide: defer indefinitely** (XL, no OSS base, low proven
  frequency). Pandoc export-from-Document covers the real need at S.
- **Mail/calendar: do not build** (XL parity trap vs Gmail). At most
  read-only agenda/inbox strip deep-linking out, after Google OAuth.
- **Code is not VS Code**: Monaco, no LSP/debugger/extensions, and LSP
  is unlisted anywhere. Either invest (XL) or — recommended —
  reposition Code as quick-edit + agent-diff-review surface. Agents
  write; Patrik reviews. Decide `.md` routing (recommend Code +
  Document preview toggle; `.docx`/`.pdf` in Document).
- Collaboration parity items imply CRDT/OT nobody has chosen; Document
  has dual truth (Tiptap JSON vs Typst). One ADR for document model +
  collaboration + formula placement before Sheet stack choice.
- Missing apps ranked: media preview in Files (S, daily), API client
  (S–M, ask first), logs/services view (M), thin tasks list over
  existing TODO/issues (S). **Verify multi-project switching exists**
  — workspace looks like the Dockflow repo itself; a VS Code replacement
  without open-folder/recent-projects is a single-project cockpit. If
  absent, that's P0.

### 18. Browser: extension decision point — Spike 1 day, build 1–2 weeks

Scramjet 2.1 core-only + hand-built controller is effectively a
maintenance fork, currently broken, 64 MB buffered. The deferred
companion extension is the only real fix for DRM/antibot/passkeys
(real-origin iframes) and demotes Scramjet to fallback. Spike MV3
header-stripping + bridge before investing in transport gaps; cap
Scramjet at "loads pages reliably" until decided. If Browser/Keychain
is the daily driver, extension jumps ahead of Sheet.

### 19. Fragile engines + dependency risk — Effort S–M ongoing

~100 direct deps, caret ranges, bleeding-edge majors (React 19, TS 7,
Tailwind 4, zod 4, AI SDK 7), no audit gate. Pin exact for critical
few; monthly deliberate upgrade window gated by `verify`; `bun audit`
in verify. Highest risk: **Scramjet** (above); **Dockview** (shell
itself — floating CSS overrides, `globalThis` api, layout migrations
make every upgrade a compat event; pin + serialize/migrate tests);
**Better Auth** (security-critical, CLI/lib version skew already);
**LiteLLM Python venv** (second runtime, env traps — re-justify vs AI
SDK direct when first key lands); dugite/@parcel/watcher (document
fallbacks). Test one real ACP agent end-to-end before more ACP UI;
persist ACP sessions + per-conversation model; token-usage footer that
"likely never shows" is a small lie — fix or remove.

### 20. Plugin/API: internal manifest now, external later — Effort M / XL

Contribution registries are good seams; panels are hardcoded, no
manifest/versioning/sandbox. Formalise internal
`definePanel({id, contributions, settings, omnibar})` — cheap, only
sane precursor. External plugins need a sandbox story given
terminal/ACP blast radius; defer deliberately. No public API (tRPC
internal; Percy mailbox is de facto integration) — only on automation
demand: scoped tokens + small REST subset from the service layer, and
version the API when Tauri ships (tRPC couples client/server deploys).

### 21. Docs + agent-process sustainability — Effort S–M

Eight self-maintaining surfaces already drift on day one (bundle
budgets, TODO referencing removed Data panel, PRD roadmap vs AUDIT fix
order, ~9 same-day AGENTS.md log entries). Freshness check is gameable;
parity counts measure inventory, not quality. Consolidate: AGENTS.md =
rules + gotchas; PRD = status + roadmap; ADR = only expensive-to-reverse
decisions, when decided; parity = only the app being built, tiered;
AUDIT/CODE-QUALITY = snapshots, delete once folded in; TODO → PRD.
AGENTS.md (20 kB) + PRD + ADRs are read by every agent — slimming is
also a context-cost fix.

Agent-driven risks are observed, not hypothetical: parallel agents, one
tree, mid-audit black screen, broken dev build, `[churn?]` findings,
stale-HMR false bugs. Mitigations: commit-per-verified-slice (#1), one
writer per hot file (`layout.ts` 1,641 lines/54 exports, `index.css`
3,040, `App.tsx`), branch/worktree per parallel task merged through
`verify`, freeze windows for audits, hard-reload protocol, test floor
(#6). One-function-per-file: apply to new code + leaf libs; retrofitting
55k lines is collision churn. Split `layout.ts`/`index.css` when next
touched, single-owner.

### 22. Smaller, still worth it

- Indexes on `userId`/`conversationId` now while tables are small;
  encrypt clipboard history at rest (plaintext today); version history
  for diagrams/settings/layout.
- i18n: EN/CS/SK claimed, ~201 hardcoded strings (Database 38, Diagram
  35, empty workspace). Finish with a lint rule or drop the claim —
  ask Patrik which language he runs; if EN, CS/SK is pure tax.
- Accessibility: hover-only actions need focus equivalents, dirty/
  highlight need non-colour cues, Diagram palette labels, skip-link/
  panel-change announcements. Base is good (aria-labels, focus rings,
  reduced motion).
- Mobile: don't build an app. Tablet single-panel read-mostly; phone =
  Percy chat + keychain OTP + **ACP permission approvals** (compounds;
  nobody else offers it). After P0 loop exists.
- Naming: "Dockflow" is a placeholder for mechanism, not purpose.
  External naming barely matters for one user; positioning decides the
  roadmap — pick them together. "Code" overpromises (see #17).
- Settings sprawl front door: 4–6 named presets, vars behind search
  (omnibar settings search already exists).

## What's already right — keep

Owner-scoped tRPC (3 public procedures); contribution-system chrome;
lazy panel chunks + bundle budgets in `verify`; zero-knowledge keychain
exception; plain Postgres (problem is backups, not the choice);
self-healing systemd stack; keychain→browser compound; Percy bridge;
honest PRD/ADR/AUDIT discipline; "verified, not stubbed" parity rule.
The architecture is coherent for a single-user appliance — risks are
durability, exposure, and sync correctness, not the stack.

## Recommended sequence

1. **Now:** commit + off-VM backup (repo + DB) → security (sign-up gate
   + AUDIT 1–6) → unbreak browser/palette/GitHub/chat + setup checklist
   → test floor → dead-code/vendor sweep.
2. **Next:** sync CAS + event bus → prod serving + migrations → logging/
   audit → context bus + merged Source Control/create-PR → command
   registry → prod-measured perf (audit numbers are dev-mode; don't
   optimise dev artefacts) → Document parity proof.
3. **Then:** Sheet (if xlsx weekly) *or* browser extension (if browser
   is daily driver) — spike extension first either way → media preview,
   multi-project verification, tablet/phone approvals.
4. **Later/never:** Slide editor, mail/calendar build, Tauri build
   (decision now), GitHub OAuth app, Apple sign-in, install-all
   libraries, ADR backfill for uncontroversial decisions, parity
   checklists beyond a prioritised top-100 for unstarted apps.

One line: stop widening, start compounding — backup, security, setup
state, context bus, PR loop. That's the version Patrik stops
alt-tabbing from.
