---
title: Custom links requirements
status: approved 2026-12-29 except signed share links deferred; link core, executor, web handler and native scheme implemented; copy-link affordances and live verification remain
updated: 2026-12-30
# req:custom-links-0001
---

# Custom links for every API action <!-- req:custom-links-0002 -->

Converted 2026-12-30 from `.agents/plans/custom-links.md` (issue <!-- req:custom-links-0003 -->
#507, constituents #1089 copy-link affordances, #1090 installed-app
verification) and the deep-link half of
`.agents/plans/cursors-deeplinks-verification.md` (#1090). Diagram
cursor presence is in [shell.md](shell.md).

Decision: every API action gets a link, generated from the one API, <!-- req:custom-links-0004 -->
never hand-registered per feature. User-visible names are Preferences
and Appearance; panel ids (`settings`, `appearance`) and intent
names stay frozen as link grammar. The setup step "Pick a profile and
theme" deep-links in-app to Appearance, Profiles & themes via
`requestSettingsTab('profiles')`.

## Principle <!-- req:custom-links-0005 -->

Same projection rule as MCP ([agent.md](agent.md)): Dockflow has <!-- req:custom-links-0006 -->
exactly one capability surface — the tRPC app router plus the
client-only UI registries (panels, keybinding commands,
toolbar/context actions, settings tabs/fields). Links are the third
projection of the same registry, beside UI clicks and MCP tools. A
new procedure, panel or command is linkable the moment it lands,
with its existing zod input schema as the link's parameter contract
and its existing `classifyTool` class (`read` / `write` / `gated`)
as the link's safety class. No per-feature link code, no second
permission model. When plugins land, the link registry becomes a
manifest projection and link paths do not change.

## Link forms <!-- req:custom-links-0007 -->

One canonical target, three spellings, all resolving through the same <!-- req:custom-links-0008 -->
parser (`parseDockflowLink`) and executor:

1. Custom scheme: `dockflow://action/<path>?<input>` — e.g. <!-- req:custom-links-0009 -->
   `dockflow://action/settings.get`,
   `dockflow://action/ui.openPanel?panelId=appearance&tab=profiles`.
   No host in the link (decision D1): links resolve against the
   current/connected host. Opening one focuses the app and runs the
   link flow.
2. HTTPS on the serving origin: `https://<host>/link/<path>?<input>` <!-- req:custom-links-0010 -->
   — same path/input grammar. The server serves the client shell for
   `/link/*`; the client parses, strips the link from the address bar
   (history replace, so inputs never linger in history/screenshots),
   and runs the flow. Works on localhost, tailnet and any future
   public origin unchanged.
3. In-app: the pending-request + window-event mechanism <!-- req:custom-links-0011 -->
   (`settings-tab-request.ts`, `settings-field-request.ts`,
   `dockflow:github-route`, `dockflow:open-document`, ...) is the
   executor's last mile instead of each surface inventing its own.

`<path>` is the tRPC procedure path verbatim <!-- req:custom-links-0012 -->
(`music.setPlaylistTracks`) or a UI-intent path in the reserved
`ui.*` namespace mirroring the MCP UI tools: `ui.openPanel`,
`ui.runCommand`, `ui.runToolbarAction`, plus `ui.openSettingsTab` /
`ui.openSettingsField`. MCP tool names
(`dockflow_music_setPlaylistTracks`) are accepted as aliases so an
agent can turn any tool it already knows into a link for the human,
and vice versa.

## Input encoding <!-- req:custom-links-0013 -->

- Flat scalar inputs ride as query parameters (`?panelId=settings`), <!-- req:custom-links-0014 -->
  coerced and validated by the procedure's own zod schema — the link
  never bypasses validation the UI/MCP path applies.
- Nested/large inputs ride as one `input=` parameter: base64url <!-- req:custom-links-0015 -->
  JSON (UTF-8), size-capped at 8 KB; bigger payloads are API calls,
  not links. Cap and decode failures fail closed with a readable
  error surface, never a silent no-op. One shared query encoder.
- Secrets never ride in links: procedures under the gated secret <!-- req:custom-links-0016 -->
  prefixes (`keychain.*`, `githubAuth.*`) are not linkable at all,
  refused at build and parse, and the copy-link affordance refuses
  inputs containing fields the schema marks sensitive.

## Execution and safety <!-- req:custom-links-0017 -->

A link is a GET from an untrusted context. It is never a CSRF cannon: <!-- req:custom-links-0018 -->

- Auth first. No session: sign-in flow, link held pending, executed <!-- req:custom-links-0019 -->
  only after sign-in. Links run as the signed-in account,
  owner-scoped exactly like UI/MCP.
- `read` actions (queries) run immediately and show their result in <!-- req:custom-links-0020 -->
  the owning surface or a result sheet when there is no surface.
- `write` actions (mutations) never run on open by default: a <!-- req:custom-links-0021 -->
  confirmation sheet names the action in human words, shows the
  decoded input, with Run / Cancel; only the explicit Run click
  executes, through the normal tRPC caller. Confirmation is the
  setting `general.deepLinkWriteConfirmation`, default on
  (decision D2).
- `gated` actions (destructive/secret, `classifyTool`) reuse the MCP <!-- req:custom-links-0022 -->
  two-step confirmation verbatim: first open returns the summary +
  confirmation token, the sheet shows it, Run re-calls with
  `_confirm`. Gated links always confirm, regardless of the write
  setting. One gate implementation for agents and links.
- Unknown path / invalid input: error sheet naming what failed; <!-- req:custom-links-0023 -->
  never fall through to a nearest-match action.
- Signed share links (server-minted expiring tokens for sharing a <!-- req:custom-links-0024 -->
  read view with someone without an account) are deferred (decision
  D3) until the invite/host-login rethink settles who a link may
  admit; unsigned links always require the clicker's own session.

## Implemented <!-- req:custom-links-0025 -->

- [x] Link core: `parseDockflowLink` / `buildDockflowLink` / <!-- req:custom-links-0026 -->
  `buildHttpsDockflowLink` in `packages/client/src/lib/deep-links/`,
  one shared query encoder (scalars as parameters, nested/null/
  unicode input in one UTF-8 base64url `input=` parameter, secret
  prefixes and malformed paths refused at build and parse).
- [x] Safety classification mirroring `classifyTool`; executor host <!-- req:custom-links-0027 -->
  `DeepLinkHost`: `/link/*` on the current host + `dockflow:deep-link`
  event, address-bar strip, UI intents and tRPC-by-path, write
  confirmation (`general.deepLinkWriteConfirmation` default on),
  gated always confirms, secret prefixes unlinkable.
- [x] Web-client protocol handler: `DeepLinkHost` registers <!-- req:custom-links-0028 -->
  `web+dockflow:` against the current origin where the browser
  allows it, landing as `?deepLink=...` through the same executor;
  unsupported/refused registration leaves the HTTPS spelling as the
  named fallback.
- [x] Native scheme registration: `tauri-plugin-deep-link` + <!-- req:custom-links-0029 -->
  single-instance focus/queue in `apps/native`, `dockflow` scheme in
  `tauri.conf.json` for desktop and mobile, cold-start queue
  (`get_current`), warm `on_open_url` to `dockflow:deep-link` emit +
  window show/focus, `take_pending_deep_links` drain into
  `DeepLinkHost`.
- [x] Agent-closable verification harness: <!-- req:custom-links-0030 -->
  `bun run verify:cursors-deeplinks`
  (`.dev/scripts/verify-cursors-deeplinks.ts`, gate
  `.dev/tests/unit/verify-cursors-deeplinks.test.ts`) proves the
  registration contract as shipped, the web-client landings
  (`?deepLink=` handler, HTTPS `/link/...`, `/link-handler` fallback,
  `web+dockflow:` registration against the current origin only,
  native queue drain + warm-event listen, address-bar strip), and
  that `dockflow://`, `web+dockflow://` and HTTPS `/link/` spellings
  of one target parse to the same action + input, with read/write/
  gated/secret-prefix behaviour as above.

## Remaining <!-- req:custom-links-0031 -->

- [ ] Copy-link affordances, generated everywhere the action already <!-- req:custom-links-0032 -->
  is (#1089): context menu on any panel/tab/row ("Copy link" from
  the context-target registry), command palette secondary action on
  every command, Preferences/Appearance tabs/fields likewise (the
  setup step is then a stored `ui.openSettingsTab?tab=profiles`
  link), MCP tool results including the equivalent link, and
  Preferences, Links (link history, revoke for signed links,
  scheme-handler status). A copy-link helper exists
  (`packages/client/src/lib/deep-links/copy-deep-link.ts`, wired in
  builtin target actions); the full affordance set is the remainder.
- [ ] Registry gate asserting every tRPC procedure + UI intent has a <!-- req:custom-links-0033 -->
  parseable link (the "basically every API action" guarantee,
  enforced like MCP projection), if not already covered by the
  harness above.
- [ ] Installed-app and live-browser verification (#1090): install <!-- req:custom-links-0034 -->
  the native build; cold-start open of
  `dockflow://action/ui.openPanel?panelId=appearance&tab=profiles`
  launches, focuses and opens Appearance, Profiles & themes with no
  host prompt; warm open focuses the running window (single
  instance); write and gated links show the confirmation sheet
  naming action + decoded input, Cancel runs nothing, a `keychain.*`
  link is refused by name; signed-out server-action link is held
  pending and executes (with confirmation) only after sign-in; web
  client accepts the `web+dockflow:` handler prompt and runs a
  `web+dockflow://action/...` link, with the HTTPS spelling as
  fallback when denied/unsupported. Needs a built/installed native
  app per desktop OS and a real browser protocol-handler prompt.
- [ ] Signed share links with expiry + revoke, after the <!-- req:custom-links-0035 -->
  invite/host-login rethink settles (D3, deferred).

## Decisions recorded 2026-12-29 <!-- req:custom-links-0036 -->

- D1: `dockflow://` action/resource links against the current host, <!-- req:custom-links-0037 -->
  no host in link; native handler plus web-client handler where the
  browser allows, fallback open inside client.
- D2: confirm before running write links, setting default on. <!-- req:custom-links-0038 -->
- D3: signed share links deferred until the invite/host-login <!-- req:custom-links-0039 -->
  rethink settles.
