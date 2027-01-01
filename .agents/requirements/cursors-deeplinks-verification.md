# Verification runbook: diagram cursors two-window + deep links installed-app <!-- req:cursors-deeplinks-verification-0001 -->

Preserved contract detail (former plan: cursors-deeplinks-verification.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:cursors-deeplinks-verification-0002 -->

Status: PLAN rows 88 (diagram cursors two-window verification) and <!-- req:cursors-deeplinks-verification-0003 -->
90 (deep links installed-app verification). The agent-closable half
is built and gate-tested; the live half is the DECISIONS remainder
named below, exercised on the serving host / an installed app.
Contracts: diagram cursors in
`plugins/diagram/functions/diagram-cursors/` +
`packages/server/src/diagram-cursors/relay-hub.ts`, deep links in
[custom-links.md](custom-links.md).

## Agent-closable evidence (runs anywhere, in the unit gate) <!-- req:cursors-deeplinks-verification-0004 -->

`bun run verify:cursors-deeplinks` <!-- req:cursors-deeplinks-verification-0005 -->
(`.dev/scripts/verify-cursors-deeplinks.ts`, core
`.dev/scripts/cursors-deeplinks-harness.ts`, gate
`.dev/tests/unit/verify-cursors-deeplinks.test.ts`) proves, through
the real modules:

- Two simulated windows on the real `BroadcastChannel` transport <!-- req:cursors-deeplinks-verification-0006 -->
  (`DIAGRAM_CURSOR_CHANNEL`), each applying frames with the exact
  `DiagramCursorLayer` rules (parse → leave-filter / upsert with
  self + document + stale filtering): presence both ways, name and
  flow position intact, self never rendered, colour stable per
  peer, initials from the name, move updates in place, a peer on
  another document stays invisible, leave removes the peer, a
  vanished peer is stale-pruned.
- The same presence through the real server relay hub: delivered to <!-- req:cursors-deeplinks-verification-0007 -->
  the room peer with the session display name restamped (a frame
  cannot impersonate), never echoed to the sender, socket close
  broadcasts leave, empty room dropped.
- The installed-app registration contract as shipped: `dockflow` <!-- req:cursors-deeplinks-verification-0008 -->
  scheme in `apps/native/tauri.conf.json` for desktop and mobile,
  `tauri-plugin-deep-link` + single-instance `deep-link` feature in
  `apps/native/Cargo.toml`, cold-start queue (`get_current`), warm
  `on_open_url` → `dockflow:deep-link` emit + window show/focus,
  and the `take_pending_deep_links` drain in
  `apps/native/src/lib.rs`.
- The web-client landings in `DeepLinkHost`: `?deepLink=` handler <!-- req:cursors-deeplinks-verification-0009 -->
  landing, HTTPS `/link/…`, `/link-handler` fallback,
  `web+dockflow:` registration against the current origin only,
  native queue drain + warm-event listen, address-bar strip.
- `dockflow://`, `web+dockflow://` and HTTPS `/link/` spellings of <!-- req:cursors-deeplinks-verification-0010 -->
  one target parse to the same action + input; read links run
  immediately, write links confirm by default
  (`general.deepLinkWriteConfirmation`), gated links always
  confirm, secret-prefix links refuse at parse; an unsupported
  browser leaves the HTTPS spelling as the named fallback.

## Live remainder — DECISIONS rows (not agent-closable) <!-- req:cursors-deeplinks-verification-0011 -->

PLAN section rule: a partially closable row keeps its agent part in <!-- req:cursors-deeplinks-verification-0012 -->
TODO with its gated remainder as a DECISIONS row naming the exact
blocker. The integrator owns PLAN edits; the remainder rows are:

### Row 88 remainder: diagram cursors two-window live verification <!-- req:cursors-deeplinks-verification-0013 -->

Blocker: needs the live client on the serving host, two real <!-- req:cursors-deeplinks-verification-0014 -->
signed-in browser windows on the same diagram, and screenshot
evidence of the rendered peer cursor (colour + label) in the
maintainer view.

1. Open the same diagram in two signed-in windows (second window a <!-- req:cursors-deeplinks-verification-0015 -->
   second account or browser profile for a distinct name/colour);
   move the pointer in window A.
2. Pass: window B shows one peer cursor chip <!-- req:cursors-deeplinks-verification-0016 -->
   (`data-testid="diagram-peer-cursor"`) tracking A in flow space
   through pan/zoom, label = name (initials with
   `diagram.cursorLabel=initials`), colour stable across moves; A
   never shows its own cursor.
3. Open a different diagram in a third window and move there: no <!-- req:cursors-deeplinks-verification-0017 -->
   cursor appears in A/B. Close window A: its cursor leaves B
   promptly (pagehide leave), never a ghost beyond
   `diagram.cursorStaleSeconds`.
4. Toggle `diagram.shareCursor` off in A (B stops seeing A) and <!-- req:cursors-deeplinks-verification-0018 -->
   `diagram.realtimeCursors` off in B (B renders no peers); restore
   both.

### Row 90 remainder: deep links installed-app and live-browser verification <!-- req:cursors-deeplinks-verification-0019 -->

Blocker: needs a built/installed native app per desktop OS (the <!-- req:cursors-deeplinks-verification-0020 -->
agent VM has no Rust toolchain or GUI session) and a real browser
protocol-handler prompt; scheme registration only exists once the
OS has the installed bundle.

1. Install the native build; with the app closed, open <!-- req:cursors-deeplinks-verification-0021 -->
   `dockflow://action/ui.openPanel?panelId=appearance&tab=profiles`
   from another app/browser. Pass: app launches (cold start),
   focuses, opens Appearance → Profiles & themes, no host prompt —
   links carry no host and resolve against the connected host.
2. With the app running, open the same link again. Pass: the <!-- req:cursors-deeplinks-verification-0022 -->
   running window focuses (single instance), no second
   process/window, panel opens.
3. Open a write link and a gated link: the confirmation sheet names <!-- req:cursors-deeplinks-verification-0023 -->
   the action + decoded input before anything runs; Cancel runs
   nothing. A `keychain.*` link is refused by name.
4. Signed out, open a server-action link: held pending, executes <!-- req:cursors-deeplinks-verification-0024 -->
   (with confirmation) only after sign-in.
5. Web client: accept the `web+dockflow:` handler registration <!-- req:cursors-deeplinks-verification-0025 -->
   prompt, then open a `web+dockflow://action/…` link from another
   page: this client opens on the current host and runs it.
   Deny/unsupported browser: the `https://<host>/link/…` spelling
   still opens the same target.
