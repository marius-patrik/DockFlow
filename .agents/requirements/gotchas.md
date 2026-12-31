# Gotchas <!-- req:gotchas-0001 -->

Do not regress these. Binding cores stay in `.agents/AGENTS.md`; this <!-- req:gotchas-0002 -->
file holds the full mechanisms. Load before touching shell layout,
settings, floating windows, Scramjet, terminal, or server guards.
Keep current same-change. Live client is served from the serving host (tailnet-only, auto-updating to `origin/dev`); the VM
serving stack is stopped/disabled and agents stay on the VM, so
systemd/VM gotchas below apply to the agent VM and self-host installs.

- `<p>` holds phrasing content only: lucide-animated icons render <!-- req:gotchas-0003 -->
  `<div><svg/></div>`, so AnimatedIcon/HoverAnimatedIcon (and ui/skeleton)
  inside a `<p>` is a hydration error — icon+text rows are `<div>`.
  Gate: `.dev/tests/unit/p-nesting.test.ts` (also covers p-rendering
  description primitives).
- A measured row's width basis is a function of its content only, <!-- req:gotchas-0032 -->
  never of the overflow partition outcome: adding the "More"
  button's width once something overflowed fed the global toolbar's
  ResizeObserver a larger allocation, which un-overflowed the row,
  which shrank it again — the titlebar jiggled 30px side to side
  forever (#1831). The partition reserves the More button inside
  the allocation; `available` is the fractional `contentRect`
  width, matching the fractional rect-measured button widths
  (integer `clientWidth` overflows a fractional row by an epsilon).
- Base UI trigger wrappers overwrite `data-slot` — target <!-- req:gotchas-0004 -->
  `[data-sidebar="menu-button"]` etc., not `data-slot`, for sidebar CSS.
- Floating windows float over the whole UI: Dockview clamps drag/resize <!-- req:gotchas-0005 -->
  to `.dv-floating-overlay-host`, which it syncs (inline) to the grid rect,
  so `boundedWithinViewport` alone bounds them to the main card.
  index.css pins the host `position:fixed; inset:0 !important` (viewport
  container, z 40 < menus/dialogs 50); positions serialize in viewport
  coords (`floatingCoords:'viewport'` in the blob; legacy main-area coords
  migrated on load). `addFloatingGroup` silently refuses edge groups —
  float via `floatGroup()` in `packages/client/src/lib/layout.ts`, which routes edge-area
  panels through a fresh grid group and collapses the emptied area.
- Edge-group `initialSize` lands off by the collapsed-strip share (35px) <!-- req:gotchas-0006 -->
  on right/bottom (280px left sidebar → 315px on the right); `ensureAreaGroup`
  follows with exact `setSize`. `updateSettingsValues` merges into the
  in-memory snapshot, which holds DEFAULTS until `applySettings` runs —
  persisting a setting during `initLayout` through it wipes user settings;
  merge into `loadLocalSettings().values` instead (see `persistSetting`).
- Settings schema is `settings.yaml` only (`settings.json` is a stale <!-- req:gotchas-0007 -->
  duplicate; keys defined only there are dead — the form never shows
  them and `mergeWithDefaults` drops stored values). Every yaml key
  needs a live consumer; `settings-defaults.generated.ts` is derived
  from the yaml by `.dev/scripts/generate-settings-defaults.ts`
  (`bun run settings:defaults`; client build/dev regenerate it, the
  root test script and verify check it is fresh). Location settings
  (omnibar/settings/language/secondary toggles) move their element in
  a customised shell layout on change (`withShellElementLocation`);
  `general.tilingLayout` re-tiles on edit and commands write it back.
- Base UI variants: `data-horizontal:` not `data-orientation` (giant tabs). <!-- req:gotchas-0008 -->
- cmdk: use `data-[selected=true]`, not presence selector. <!-- req:gotchas-0009 -->
- HMR resets module-level Dockview api — api on globalThis + <!-- req:gotchas-0010 -->
  `ensureLayoutWiring()`. Stale HMR chunks after restarts break clicks:
  advise hard reload after shell changes.
- `bunx` not on PATH; use `bun x`. TypeScript 7 removed `baseUrl`. <!-- req:gotchas-0011 -->
- Embedded Postgres as root: postgres user recreation, `umask 022`, <!-- req:gotchas-0012 -->
  o+x/o+rX perms; systemd PATH needs `/usr/sbin` (useradd) and
  `/opt/hatch-image/bin` (nested bun). LiteLLM hijacks `DATABASE_URL`;
  httpx needs bracketed-IPv6 `NO_PROXY` (fixed in unit).
- **VM egress needs the proxy; systemd inherits none.** Direct outbound <!-- req:gotchas-0013 -->
  TLS from the VM fails (intercepted: `tls: first record does not look
  like a TLS handshake`). Interactive shells get credentialed
  `HTTPS_PROXY` from the runtime; systemd services get nothing unless
  the unit sets it — this broke GitHub `gh` device login (and would hit
  Octokit, browser fetch, HIBP, LiteLLM providers). Units set
  unauthenticated `http://hatch-egress-proxy:3128` (works, cf.
  `.dev/ops/tunnel.sh`); `github-auth.ts` also falls back to it for `gh` +
  identity fetch (`DOCKFLOW_EGRESS_PROXY` override, empty disables).
  After editing a canonical unit, `.dev/ops/ensure-stack.sh` syncs it to
  /etc and restarts the stack (watchdog does this within ~10 min).
- **systemd services have no HOME** (`USER=root`, `homedir()` = `/root`): <!-- req:gotchas-0014 -->
  home-relative paths miss live while working in interactive shells —
  this broke pandoc/typst lookup (`~/workspace/tools/...`), so every
  Document conversion failed. Resolve tools relative to the source file
  (`document-tools.ts` `toolsBin`), and the API unit pins `HOME`,
  `PANDOC_BIN`, `TYPST_BIN`. Same class as the egress-proxy gotcha.
- Monaco crashes on short hex token colours (`#000`) — always normalise. <!-- req:gotchas-0015 -->
- `group.api.boundingBox` is relative to the Dockview root, not the <!-- req:gotchas-0016 -->
  viewport — add the root rect before using it for floating-window
  (viewport) coordinates, or windows spawn under the titlebar.
- `Bun.Terminal` does not setsid/TIOCSCTTY: spawn the shell via <!-- req:gotchas-0017 -->
  `setsid -c` on Linux or bash has no job control (Ctrl+Z/fg/bg).
- Extra terminal sessions are dynamic tabs `terminal:<n>` (component <!-- req:gotchas-0018 -->
  `terminal-session`, profile in Dockview params); the panel owns its
  tab title (live cwd), so layout retitle/open paths skip terminal ids.
  OSC 633/7 parsing is always on; `terminal.shellIntegration` only
  controls hook injection. Profile `cwd=`/`env:` apply to local
  terminals only, never SSH sessions.
- Gap measurements: group boxes touch by design (half-gap padding <!-- req:gotchas-0019 -->
  inside each); measure card borders (header/content rects), which
  sit exactly `--main-gap` apart on every side.
- Button-based cards/rows inherit `whitespace-nowrap shrink-0` — override <!-- req:gotchas-0020 -->
  with `min-w-0 shrink whitespace-normal` or text spills over neighbours;
  bare `grid` columns size to min-content — use `minmax(0,1fr)`.
- Scramjet SW/inject/transport source lives in <!-- req:gotchas-0021 -->
  `packages/client/assets/scramjet/`; Rsbuild `server.publicDir`
  copies the client assets dir verbatim to the served root, so the
  SW still registers from `/scramjet/sw.js` with scope `/scramjet/`.
  `URL.createObjectURL` doesn't exist in
  ServiceWorkerGlobalScope (stub before importScripts);
  `navigator.serviceWorker.ready`/`.controller` never settle/apply for
  the panel page outside scope `/scramjet/` — message
  `registration.active`. Scramjet core dereferences
  `parsed.trackedClient!.history` for document/iframe fetches but only
  creates a trackedClient when `clientId` is non-empty — the initial
  iframe navigation from the uncontrolled panel page has
  `event.clientId === ''`, so the SW must pass
  `event.resultingClientId` (aliased to the initiating frame's tracked
  client so history survives navigations) or every first load crashes
  with "Cannot read properties of undefined (reading 'history')".
  Serve the bundled scramjet build (`dist/scramjet_bundled.js`,
  embedded wasm + synchronous `setWasm` at load) in every context —
  SW, proxied page, proxied worker; the plain build needs a manual
  `setWasm()` per context and page-side JS rewriting fails without
  it ("rewriter wasm not found"). Asset URLs are versioned
  (`?v=bundled-1`) because asset responses cache for a day. The
  proxied iframe needs a non-empty unique `name`
  (`browserFrameName(tabId)`) or core logs "YOU NEED TO USE
  `new ScramjetFrame()`" and `_top`/`_parent` rewriting returns
  null; it carries no `sandbox` (same-origin by design, so
  allow-scripts+allow-same-origin is an escapable no-op). The panel
  re-sends SW config every keepalive (15s): the SW rebuilds profile
  handlers only when config actually changes, or trackedClients/
  history wipe mid-load.
  VM DNS resolves public hostnames to egress-proxy fake IPs
  (198.18.0.0/15); the SSRF guard (`packages/server/src/upstream-url.ts`) exempts
  that exact shape (hostname, all answers fake-IP, proxy configured) or
  it blocks every site as "private".
- `selectedFile` in the store is only ever set, never cleared on tab <!-- req:gotchas-0022 -->
  close/switch — file highlighting must derive from the active panel
  id (`useActiveFilePath()` in `packages/client/src/store/app-store.ts`), not
  `selectedFile`, or closed files stay highlighted.
- Sidebar column sizing contract (`instanceStyle` in ShellLayout): <!-- req:gotchas-0023 -->
  fixed elements (Pinned, account) are intrinsic-height, shrink 0;
  the growing lower section starts at flex-basis 0% and scrolls
  internally. Basis:auto + shrinkable siblings let a tall list's
  intrinsic height shrink Pinned's wrapper below its content, which
  overflowed and overlapped the section. List rows in the sidebar
  views need min-w-0 + truncate and grid lists
  `grid-cols-[minmax(0,1fr)]`, or the implicit grid column sizes to
  min-content and rows clip off the right edge.

- **Path/SSRF guards are shared, never re-implemented per panel:** <!-- req:gotchas-0024 -->
  `packages/server/src/workspace-path.ts` checks requested AND symlink-resolved
  targets (`.env*` via symlink is refused; delete/rename of the link
  itself uses `allowFinalSymlink`), `packages/server/src/upstream-url.ts` is the
  SSRF policy for browser + PDF proxy (DNS answers checked, redirects
  followed manually per hop; metadata/link-local always blocked,
  loopback only with browser's explicit local opt-in, LAN only where
  allowed). DNS-rebinding TOCTOU remains (fetch re-resolves).
  wisp-js options are process-global: fixed strict, never mutated per
  connection — per-request policy lives in the fetch/WS transport, so
  wisp cannot reach private/loopback even with allowLocalNetwork on.
  Terminal PTY env is an allowlist (`packages/server/src/terminal-env.ts`),
  never `process.env`. Root internal dirs `data/` (GitHub tokens in
  `data/gh/*/hosts.yml`, profile mirrors, SQLite files), `.git/` and
  `.postgres-data/` are refused read+write by the shared guard
  (requested and symlink-resolved; nested  stays ordinary),
  hidden in listings/search/watcher/git, and `data/` is gitignored.
  Built-in DB internal tables are hidden/blocked unless the owner
  account (Assistant-bridge rule) enables `database.showInternalTables`
  (server-protected key, stripped for non-owners on settings save);
  raw SQL on the built-in connection runs single-statement under the
  restricted `dockflow_panel` role (internal tables revoked, COPY to
  file/program and server-file functions denied) whenever they are not
  revealed. Read-only SQL is single-statement engine-enforced on every
  engine: PG extended protocol + read-only txn, MySQL dedicated
  `multipleStatements:false` connection + read-only txn, SQLite
  separate readonly connection (ATTACH/load_extension refused).
  Regression checks: `.dev/scripts/security-smoke.ts`.
- **Caps before buffering, one upstream fetch** (2026-12-27, plan <!-- req:gotchas-0025 -->
  `.agents/requirements/streaming-caps.md`): every server body read goes through
  `readBodyWithCap` (streaming counter, cancels producer at cap);
  `fetchUpstream` (`packages/server/src/fetch-upstream.ts`) is the one upstream
  fetch — manual redirects, per-hop SSRF guard, `Authorization`/`Cookie`/
  URL userinfo stripped when a hop changes origin or downgrades
  https→http, declared content-length refused pre-read. Request bodies
  capped at the edge in `index.ts` (`capRequestBody`: auth 2 MB, chat
  32 MB, tRPC 64 MB, browser transport 96 MB); base64 uploads
  length-checked pre-decode (`decodeBase64WithCap`). SSRF guard
  classifies embedded-IPv4 IPv6 forms (mapped/compatible/NAT64/6to4/
  Teredo) by the embedded address. Clipboard item combined cap 2 MB,
  list byte budget 8 MB; ACP terminal output limit clamped 1 KB–4 MB
  with byte-counted tail. Checks: `.dev/scripts/streaming-caps-smoke.ts`.
- `/api/watch` socket (`packages/client/src/lib/watch.ts`): settings read via ref so a <!-- req:gotchas-0026 -->
  `files.watcherExclude` change never reopens the socket; no `onerror`
  close (onclose owns reconnect); CONNECTING sockets close on open via
  `closeSocketQuietly` (immediate close logs "closed before the
  connection is established"); backoff (`watchReconnectDelay`, cap
  30s) resets only after 5s stable open, so proxy 502s and
  open-then-drop flaps keep backing off. Shell chrome mounts
  (`PinnedAppsHost` in App) sit inside `PanelErrorBoundary compact` —
  a dock crash shows a retry strip, never takes the shell down.
  Gate: `.dev/tests/unit/watch-socket.test.ts`.
- Panel sockets + audio graphs survive StrictMode remounts by <!-- req:gotchas-0027 -->
  deferring teardown a tick: TerminalPanel defers its WS connect
  (`setTimeout 0`, cleanup cancels + `closeSocketQuietly`) and Music
  defers its AudioContext close (remount cancels; the media element's
  source node is bound to that context for life, closing silences it
  and `resume()` rejects as closed — always `resumeAudioContext`).
- Browser transport metadata frames into the response body <!-- req:gotchas-0028 -->
  (`frame-fetch-result.ts`: uint32 BE length + JSON + body), never
  response headers: YouTube-scale header sets base64 to ~16 KB and
  overflow Node's 16 KB header limit in the dev proxy, failing the
  proxied fetch as 500/502 while the upstream fetch succeeded.
  Transport asset bumps (`transport.js?v=N`, SW + inject in sync)
  ship parser changes; fetch failures map via `fetchErrorStatus`
  (abort 499, timeout 504, cap 413, else 502) to the SW error page.
- **Expected unavailable/conflict is not an HTTP error** (2026-12-28): <!-- req:gotchas-0029 -->
  ambient/polling/auto paths answer typed results instead of tRPC
  errors the browser logs per mount/poll/edit — GitHub not connected
  via `tryGithubClient` (`githubBranchPullRequest`/`githubRepoMeta`/
  unread badge; card stops polling while unavailable), missing
  pandoc/typst via `missingToolMessage` (`document.convert`/
  `compileTypst` return `unavailable`, client throws locally once
  through its existing error path), stale-base autosave 409 via
  `saveWithConflictRetry` + monotonic `advanceSaveBase` (layout,
  diagrams; adopt current base when retries exhaust so the next save
  never re-sends the same stale base). User-initiated actions keep
  real errors. Gate: `.dev/tests/unit/console-errors-desktop.test.ts`.
- `layouts.save` is idempotent for an identical blob; the client <!-- req:gotchas-0030 -->
  re-pushes only on a strictly newer timestamp with canonical-JSON
  dedupe (no 409 save loop). Sheet View validates refs/zoom
  fail-closed, syncs zoom/mode only to the window showing that sheet,
  and offers custom zoom percent. Backup/restore (`.dev/ops/backup.md`,
  pg_dump + sha256 manifest, fail-closed guards, drill) probes pg
  binaries honouring the passed env; `db:push` refuses production
  (`.dev/scripts/db-push.ts`) and ensure-stack renders/installs/enables
  the daily backup timer.
- Sheet review mentions ignore plain emails/trailing punctuation (one <!-- req:gotchas-0031 -->
  canonical `parseMentions`); note conversion is atomic; blank alt
  text flags. Agent-slot claim is refused with exit 75 under overload
  (`DOCKFLOW_ALLOW_OVER_LOAD` overrides). `user_email_lower_idx` is a
  unique `lower(email)` index.
