# Architecture notes (moved from AGENTS.md, autonomy phase 2 split) <!-- req:architecture-0001 -->

Reference, not rules: binding rules stay in `.agents/AGENTS.md`. <!-- req:architecture-0002 -->
Load this when touching shell/panels/server architecture. Keep
current same-change.

## Architecture notes <!-- req:architecture-0003 -->

- Serving: live client from the serving host, tailnet-only <!-- req:architecture-0004 -->
  `https://host.example.ts.net:8443` (Tailscale Serve to desktop
  `127.0.0.1:5173`), auto-updating to `origin/dev`; agents stay on the
  VM and the VM serving stack is stopped/disabled. Self-hosting is the
  target and the server runs anywhere. Desktop verified signed-in
  24/24 panels, console clean (2026-12-29); CI green; `dev` is
  direct-push, `main` promotion-only.
- Titlebar layout: host selector in the account menu; location <!-- req:architecture-0005 -->
  selector + chevron are part of the omnibar in the titlebar after the
  separator, then the global toolbar. Apps use the global toolbar
  (configurable; when it is not placed, apps get their own). Omnibar
  placement and app search inputs are separate preferences and can
  both be used. Everything configurable; no profile/person special
  cases.
- Panels: Files, Git (Source Control), GitHub, Code, Diagram (ex-Mermaid), <!-- req:architecture-0006 -->
  Database, Terminal, Preferences/Appearance, Agent, Browser (+`browser:<id>`), Keychain,
  Document (+`document:<path>`, legacy `pdf:` aliases). Two secondary tab
  areas, both native Dockview edge groups with tabs draggable to/from main
  and each other: secondary panel (bottom/right/left/top, `mod+j`) and
  secondary sidebar (left/right, side independent of main sidebar,
  `mod+alt+b`, width setting). Dockview allows one edge group per
  position: if both want the same side, the area being opened/moved takes
  it and the other flips to the opposite side (setting updated). Shared
  machinery in `packages/client/src/lib/layout.ts` (`EdgeArea`); shell-layout config is
  version 2 (v1→v2 migration appends the secondary-sidebar toggle).
- Diagram: interactive-first React Flow visual editor (lazy chunk <!-- req:architecture-0007 -->
  `DiagramVisualEditor.tsx`) + Monaco code view; bidirectional sync in
  `packages/client/src/lib/diagram-model.ts` (flowchart subset parse/generate). Persisted
  source of truth stays Mermaid `code` (localStorage + Postgres `diagrams`,
  name/code only — no JSON column/migration); layout/actor/note/routing ride
  in a trailing `%% dockflow:visual {json}` comment. Non-flowchart types stay
  code+preview with a notice; unparsed lines are preserved verbatim
  (`extraLines`) and warned about, never silently dropped.
- Preferences/Appearance: schema repo-root `settings.yaml` (canonical; <!-- req:architecture-0008 -->
  `settings.json` is a stale duplicate) (sections General/Layout/
  Appearance/per-app; every field described; cleanup contract
  `.agents/plans/settings-cleanup.md`), custom renderer, shadcn field +
  zod, values localStorage + Postgres, per profile. Renamed keys keep
  permanent read aliases (`packages/client/src/lib/setting-key-aliases.ts`, migrated at
  every ingress by `migrateSettingKeys`); write current names only. Parametric theming `packages/client/src/lib/theme.ts`
  (125+ vars); Monaco/xterm/Mermaid/Dockview follow vars. Colour parsing
  `packages/client/src/lib/color/` (one function per file); `themeColorHex()` normalises for Monaco/xterm.
  Monaco: `--editor-*` vars default to shell var() chains (syntax rides the
  terminal palette; profiles set editor+syntax+`--font-mono` explicitly);
  `buildMonacoTheme` derives every chrome surface (widgets/minimap/
  scrollbars/brackets/diff/peek) from the palette, `useMonacoOptions`
  (font/density/motion) is the one options source for all Monaco surfaces,
  widget radius/shadow/font CSS in index.css. Re-derives on theme-stack,
  accent, density, highlight and <html> attribute changes.
- Shell layout edit mode: element registry `packages/client/src/lib/shell-layout.ts`, <!-- req:architecture-0009 -->
  config persisted `general.shellLayout`; seeded from location settings
  until first edit. Right-clicking any shell element (instance wrapper
  `data-shell-instance`, or a pinned-apps surface) offers Configure…
  (edit mode, element selected; inspector shows instance flex/style
  plus every global setting the element owns via `settingsKeys` on its
  registry def) and Remove element (pinned surfaces hide via
  `general.pinnedPlacement: hidden`); re-add from the edit palette.
- Pinned apps placement (`general.pinnedPlacement`, ADR-0025): sidebar | <!-- req:architecture-0010 -->
  activity-bar (left/right/top/bottom/hidden, independent of main
  sidebar) | dock-floating (macOS, bottom/left/right, magnification
  setting). The Windows taskbar is the bottom activity bar with
  `general.activityBarAlign: center`, `general.activityBarStartButton`,
  labels setting and `--activitybar-*` geometry — general options, no
  taskbar/edge-dock component (stored `dock-edge` migrates to
  `activity-bar-bottom`). Omnibar location `activity-bar` (replaced
  `sidebar`) renders the search field/button inside the pinned surface.
  Surfaces in `packages/client/src/components/PinnedApps.tsx` share button/badges/
  drag-reorder/context actions (`pinned-app` target, Placement submenu)
  and `data-highlight-active`; `pinned-list` shell element is the sidebar
  surface (placeholder in edit mode otherwise, inspector carries the
  placement selects). Profile defaults: VS Code activity bar, macOS
  floating dock, Windows bottom activity bar (titlebar+statusbar hidden
  via `hiddenRegions`), Dockflow/Claude/ChatGPT sidebar.
- Sidebar lower section (element id `file-tree`): header dropdown <!-- req:architecture-0011 -->
  switches Files / Source Control / GitHub / Outline / Search
  (`general.sidebarSection`, `packages/client/src/components/SidebarSection.tsx`).
  Unified components, density variant only: `FileTree`,
  `SourceControl`, `GitHubBrowser`, `WorkspaceSearchResults`
  (compact = sidebar, comfortable = tab; tab wrappers keep
  toolbar/omnibar/diff). Sidebar diff click parks a pending selection
  (`requestGitDiff`) and opens the Git tab; Outline/Search line jumps
  park a reveal request (`packages/client/src/lib/outline.ts`, editor consumes it).
  `git.discard` endpoint: worktree/staged/untracked modes.
- Agent: AI SDK → LiteLLM; ACP agents stdio, fs/terminal restricted to project <!-- req:architecture-0012 -->
  root; Assistant bridge via `~/workspace/assistant-bridge/{inbox,outbox,processed}`
  (protocol `.dev/ops/assistant-bridge.md`) — inbox messages are the owner's own
  authenticated messages.
- Browser: Scramjet rewriting proxy, native iframes, SW scope `/scramjet/`, <!-- req:architecture-0013 -->
  server-mediated transport, auth-gated wisp endpoint. Hard limits accepted:
  Widevine DRM origin-binding, antibot (VM IP/TLS fingerprint). Companion
  extension deferred (build later). Iframe permissions default-deny:
  sandbox `allow-scripts allow-same-origin allow-forms allow-popups
  allow-downloads`, `allow="autoplay; fullscreen"` only.
- Keychain: client-side envelope crypto (Argon2id KEK → wrapped vault key → <!-- req:architecture-0014 -->
  per-item XChaCha20-Poly1305), virtual passkey authenticator (ES256,
  fmt-none). Metadata plaintext for search (documented trade-off).
  Page→vault requests go through the one shell-mounted
  `KeychainBridgeHost` (lazy chunk): source binds to a registered
  Browser iframe (`plugins/browser/functions/browser-frame-registry.ts`), page identity is
  the panel-read proxied URL, rpId/autofill host validate against it
  (`packages/client/src/lib/keychain-bridge-validation.ts`), user confirms every secret
  release, responses are origin-pinned. Contract:
  `.agents/requirements/browser-keychain-trust-boundary.md`.
- Document: one editor any file type; Tiptap WYSIWYG + Typst source + <!-- req:architecture-0015 -->
  LaTeX/Markdown; pandoc `--sandbox` conversions. Processing is
  server-side (`document.pdf.*` pdf-lib ops + pdf.js text extraction,
  `document.typst.*` Tiptap↔Typst serialization; contract
  `.agents/requirements/server-processing-phase-1.md`); client keeps PDF
  rendering/search, redaction-box drawing + page rasterisation, and
  outline/plain-text UI derivation. Shared contract types:
  `packages/client/src/lib/document-types.ts` (import-free, server-safe).
  Full Word parity is not achievable custom — gaps documented to the maintainer.
- Database: Postgres/MySQL/SQLite, saved connections, AES-256-GCM encrypted <!-- req:architecture-0016 -->
  passwords, SQL console read-only toggle default ON (engine-enforced).
- Auth: Better Auth email/password live. GitHub via `gh` CLI device flow <!-- req:architecture-0017 -->
  (no OAuth app): per-user `GH_CONFIG_DIR=data/gh/<user>/` (0700,
  `--insecure-storage` for isolation), token encrypted in
  `github_connections` (db-connection encryption), Octokit falls back to
  it; `GH_BIN` override. Logout is local only, no GitHub revocation.
  Google/Apple sign-in deferred (disabled); GitHub sign-in supports
  own OAuth public client_id, PAT fallback and the `gh` device flow. Registration open; host access is
  the `user.host_access` flag (default false, read fresh per gated
  call): terminal/watch WS, files, git, database writes, ACP and
  gated MCP tools require it (`hostProcedure`,
  `packages/server/src/host-access.ts`, contract `.agents/plans/host-access.md`).
  Owner grants per account in Preferences → Host access.
- Clipboard: one API `packages/client/src/lib/clipboard.ts` (migration barrel; <!-- req:architecture-0018 -->
  implementations one function per file in `packages/client/src/lib/clipboard/`, shared
  state in named `*-state.ts` modules; same pattern for
  `packages/client/src/lib/keychain-crypto/` and `packages/server/src/db-drivers/` — god-file
  splits phase 1, 2026-12-27) (write/read text/rich/image,
  execCommand fallback, permission-denied toasts); never call
  `navigator.clipboard` ad hoc. History localStorage + Postgres
  (`clipboard_items`), manager dialog + shell element + `mod+shift+v`;
  sensitive copies (keychain, password fields,
  `[data-clipboard-sensitive]`) never enter history. Context-menu
  clipboard section everywhere; per-surface providers (Monaco, xterm,
  DB grid, file tree, browser iframe via inject bridge).

- Async ownership (ADR-0027, contract `.agents/requirements/async-ownership.md`): <!-- req:architecture-0019 -->
  every save sequences through `createRevisionedSaveQueue`
  (`packages/client/src/lib/save-queue/`, single-flight + coalescing + revisions +
  generation tombstone) — Document per document, Diagram per diagram
  key, Settings one shared queue (`settings-save-queue.ts`), Layout in
  App. Whole-record server saves accept `baseUpdatedAt` (CONFLICT when
  stale). Account epoch (`packages/client/src/lib/account-epoch.ts`) guards async
  completions; settings/clipboard mirrors are per-account keys
  (`<base>:<userId|anonymous>`, legacy claimed once by first account).
  Vault epoch: lock/unlock/vault-change bump it, key+plaintext exist
  only in one epoch of one vault. Shell-layout instance ids are
  deterministic; applySettings reuses an unchanged layout object.

## Remote server host shell (2026-12-28) <!-- req:architecture-0020 -->

Client-owned registry (`plugins/remote/functions/remote-servers/`), no hardcoded <!-- req:architecture-0021 -->
server. ssh-forward entries: Tauri runner (`apps/native/src/ssh_runner.rs`,
probe/tunnel/stop, native argv allowlist, stdin closed, no passwords)
→ probe `id -un` → TOFU fingerprint persisted per server
(`known-host-keys.ts`) → `ssh -N -L` on a per-server derived local
port; old tunnel retired only after the new server proves out,
failed candidate torn down. needs-auth + host-key dialogs mount at
shell level (`RemoteSessionDialogs`). Web client has no runner and
reports `ssh-bootstrap-unavailable`. Contract:
`.agents/plans/remote-server-login.md`.

## Data-loss safety (UX §12, 2026-12-28) <!-- req:architecture-0022 -->

File delete moves the payload to the per-account trash store <!-- req:architecture-0023 -->
(`data/file-trash/<userId>/<id>/`, `packages/server/src/file-trash/`, 30-day
retention purged opportunistically); git discard snapshots first.
`files.trashList`/`files.trashRestore` (overwrite only for discard
undo) back the Undo toasts; SSH-host delete/discard stay remote and
untrashed. Recovery mirrors are account-scoped via
`accountMirrorKey`: hot-exit buffers (30-day expiry, recovered
notice), untitled buffer, terminal scrollback (500 lines/128k, 7
days), layout history ring (20 arrangements, context-menu
Previous/Next layout). Legacy unscoped buffer keys are removed
unread, never claimed by the next account.
