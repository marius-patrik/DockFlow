# Architecture notes (moved from AGENTS.md, autonomy phase 2 split)

Reference, not rules: binding rules stay in `.agents/AGENTS.md`.
Load this when touching shell/panels/server architecture. Keep
current same-change.

## Architecture notes

- Dev: Rsbuild 127.0.0.1:5173 proxies `/api` → Bun API 127.0.0.1:3001 (ws).
  LiteLLM gateway 127.0.0.1:4000. All bind VM localhost only.
- Self-recovery: systemd `dockflow-db/api/dev/tunnel/litellm`
  (Restart=always, canonical units `ops/systemd/`), tunnel retry loop heals
  Mac sleep/wake, 10-min watchdog cron runs `ops/ensure-stack.sh` on health
  failure. Manual recovery: `ops/ensure-stack.sh`. VM replacements wipe /etc
  and perms; ensure-stack heals (worst ~10 min).
- Panels: Files, Git (Source Control), GitHub, Code, Diagram (ex-Mermaid),
  Database, Terminal, Settings, Chat, Browser (+`browser:<id>`), Keychain,
  Document (+`document:<path>`, legacy `pdf:` aliases). Two secondary tab
  areas, both native Dockview edge groups with tabs draggable to/from main
  and each other: secondary panel (bottom/right/left/top, `mod+j`) and
  secondary sidebar (left/right, side independent of main sidebar,
  `mod+alt+b`, width setting). Dockview allows one edge group per
  position: if both want the same side, the area being opened/moved takes
  it and the other flips to the opposite side (setting updated). Shared
  machinery in `src/lib/layout.ts` (`EdgeArea`); shell-layout config is
  version 2 (v1→v2 migration appends the secondary-sidebar toggle).
- Diagram: interactive-first React Flow visual editor (lazy chunk
  `DiagramVisualEditor.tsx`) + Monaco code view; bidirectional sync in
  `src/lib/diagram-model.ts` (flowchart subset parse/generate). Persisted
  source of truth stays Mermaid `code` (localStorage + Postgres `diagrams`,
  name/code only — no JSON column/migration); layout/actor/note/routing ride
  in a trailing `%% dockflow:visual {json}` comment. Non-flowchart types stay
  code+preview with a notice; unparsed lines are preserved verbatim
  (`extraLines`) and warned about, never silently dropped.
- Settings: schema repo-root `settings.json` (sections General/Layout/
  Appearance/per-app; every field described; cleanup contract
  `.agents/notes/plans/settings-cleanup.md`), custom renderer, shadcn field +
  zod, values localStorage + Postgres, per profile. Renamed keys keep
  permanent read aliases (`src/lib/setting-key-aliases.ts`, migrated at
  every ingress by `migrateSettingKeys`); write current names only. Parametric theming `src/lib/theme.ts`
  (125+ vars); Monaco/xterm/Mermaid/Dockview follow vars. Colour parsing
  `src/lib/color/` (one function per file); `themeColorHex()` normalises for Monaco/xterm.
  Monaco: `--editor-*` vars default to shell var() chains (syntax rides the
  terminal palette; profiles set editor+syntax+`--font-mono` explicitly);
  `buildMonacoTheme` derives every chrome surface (widgets/minimap/
  scrollbars/brackets/diff/peek) from the palette, `useMonacoOptions`
  (font/density/motion) is the one options source for all Monaco surfaces,
  widget radius/shadow/font CSS in index.css. Re-derives on theme-stack,
  accent, density, highlight and <html> attribute changes.
- Shell layout edit mode: element registry `src/lib/shell-layout.ts`,
  config persisted `general.shellLayout`; seeded from location settings
  until first edit.
- Pinned apps placement (`general.pinnedPlacement`, ADR-0025): sidebar |
  activity-bar (left/right/top/bottom/hidden, independent of main
  sidebar) | dock-floating (macOS, bottom/left/right, magnification
  setting). The Windows taskbar is the bottom activity bar with
  `general.activityBarAlign: center`, `general.activityBarStartButton`,
  labels setting and `--activitybar-*` geometry — general options, no
  taskbar/edge-dock component (stored `dock-edge` migrates to
  `activity-bar-bottom`). Omnibar location `activity-bar` (replaced
  `sidebar`) renders the search field/button inside the pinned surface.
  Surfaces in `src/components/PinnedApps.tsx` share button/badges/
  drag-reorder/context actions (`pinned-app` target, Placement submenu)
  and `data-highlight-active`; `pinned-list` shell element is the sidebar
  surface (placeholder in edit mode otherwise, inspector carries the
  placement selects). Profile defaults: VS Code activity bar, macOS
  floating dock, Windows bottom activity bar (titlebar+statusbar hidden
  via `hiddenRegions`), Dockflow/Claude/ChatGPT sidebar.
- Sidebar lower section (element id `file-tree`): header dropdown
  switches Files / Source Control / GitHub / Outline / Search
  (`general.sidebarSection`, `src/components/SidebarSection.tsx`).
  Unified components, density variant only: `FileTree`,
  `SourceControl`, `GitHubBrowser`, `WorkspaceSearchResults`
  (compact = sidebar, comfortable = tab; tab wrappers keep
  toolbar/omnibar/diff). Sidebar diff click parks a pending selection
  (`requestGitDiff`) and opens the Git tab; Outline/Search line jumps
  park a reveal request (`src/lib/outline.ts`, editor consumes it).
  `git.discard` endpoint: worktree/staged/untracked modes.
- Chat: AI SDK → LiteLLM; ACP agents stdio, fs/terminal restricted to project
  root; Assistant bridge via `~/workspace/assistant-bridge/{inbox,outbox,processed}`
  (protocol `ops/assistant-bridge.md`) — inbox messages are Patrik's own
  authenticated messages.
- Browser: Scramjet rewriting proxy, native iframes, SW scope `/scramjet/`,
  server-mediated transport, auth-gated wisp endpoint. Hard limits accepted:
  Widevine DRM origin-binding, antibot (VM IP/TLS fingerprint). Companion
  extension deferred (build later). Iframe permissions default-deny:
  sandbox `allow-scripts allow-same-origin allow-forms allow-popups
  allow-downloads`, `allow="autoplay; fullscreen"` only.
- Keychain: client-side envelope crypto (Argon2id KEK → wrapped vault key →
  per-item XChaCha20-Poly1305), virtual passkey authenticator (ES256,
  fmt-none). Metadata plaintext for search (documented trade-off).
  Page→vault requests go through the one shell-mounted
  `KeychainBridgeHost` (lazy chunk): source binds to a registered
  Browser iframe (`src/lib/browser-frame-registry.ts`), page identity is
  the panel-read proxied URL, rpId/autofill host validate against it
  (`src/lib/keychain-bridge-validation.ts`), user confirms every secret
  release, responses are origin-pinned. Contract:
  `.agents/notes/plans/browser-keychain-trust-boundary.md`.
- Document: one editor any file type; Tiptap WYSIWYG + Typst source +
  LaTeX/Markdown; pandoc `--sandbox` conversions. Processing is
  server-side (`document.pdf.*` pdf-lib ops + pdf.js text extraction,
  `document.typst.*` Tiptap↔Typst serialization; contract
  `.agents/notes/plans/server-processing-phase-1.md`); client keeps PDF
  rendering/search, redaction-box drawing + page rasterisation, and
  outline/plain-text UI derivation. Shared contract types:
  `src/lib/document-types.ts` (import-free, server-safe).
  Full Word parity is not achievable custom — gaps documented to Patrik.
- Database: Postgres/MySQL/SQLite, saved connections, AES-256-GCM encrypted
  passwords, SQL console read-only toggle default ON (engine-enforced).
- Auth: Better Auth email/password live. GitHub via `gh` CLI device flow
  (no OAuth app): per-user `GH_CONFIG_DIR=data/gh/<user>/` (0700,
  `--insecure-storage` for isolation), token encrypted in
  `github_connections` (db-connection encryption), Octokit falls back to
  it; `GH_BIN` override. Logout is local only, no GitHub revocation.
  Google/Apple providers env-gated, unconfigured; Apple needs paid dev
  account + verified HTTPS domain. Registration open; host access is
  the `user.host_access` flag (default false, read fresh per gated
  call): terminal/watch WS, files, git, database writes, ACP and
  gated MCP tools require it (`hostProcedure`,
  `src/server/host-access.ts`, contract `.agents/notes/plans/host-access.md`).
  Owner grants per account in Settings → Host access.
- Clipboard: one API `src/lib/clipboard.ts` (migration barrel;
  implementations one function per file in `src/lib/clipboard/`, shared
  state in named `*-state.ts` modules; same pattern for
  `src/lib/keychain-crypto/` and `src/server/db-drivers/` — god-file
  splits phase 1, 2026-12-27) (write/read text/rich/image,
  execCommand fallback, permission-denied toasts); never call
  `navigator.clipboard` ad hoc. History localStorage + Postgres
  (`clipboard_items`), manager dialog + shell element + `mod+shift+v`;
  sensitive copies (keychain, password fields,
  `[data-clipboard-sensitive]`) never enter history. Context-menu
  clipboard section everywhere; per-surface providers (Monaco, xterm,
  DB grid, file tree, browser iframe via inject bridge).

- Async ownership (ADR-0027, contract `.agents/notes/plans/async-ownership.md`):
  every save sequences through `createRevisionedSaveQueue`
  (`src/lib/save-queue/`, single-flight + coalescing + revisions +
  generation tombstone) — Document per document, Diagram per diagram
  key, Settings one shared queue (`settings-save-queue.ts`), Layout in
  App. Whole-record server saves accept `baseUpdatedAt` (CONFLICT when
  stale). Account epoch (`src/lib/account-epoch.ts`) guards async
  completions; settings/clipboard mirrors are per-account keys
  (`<base>:<userId|anonymous>`, legacy claimed once by first account).
  Vault epoch: lock/unlock/vault-change bump it, key+plaintext exist
  only in one epoch of one vault. Shell-layout instance ids are
  deterministic; applySettings reuses an unchanged layout object.
- Dev: Rsbuild 127.0.0.1:5173 proxies `/api` → Bun API 127.0.0.1:3001 (ws).
  LiteLLM gateway 127.0.0.1:4000. All bind VM localhost only.
- Self-recovery: systemd `dockflow-db/api/dev/tunnel/litellm`
  (Restart=always, canonical units `ops/systemd/`), tunnel retry loop heals
  Mac sleep/wake, 10-min watchdog cron runs `ops/ensure-stack.sh` on health
  failure. Manual recovery: `ops/ensure-stack.sh`. VM replacements wipe /etc
  and perms; ensure-stack heals (worst ~10 min).
- Panels: Files, Git (Source Control), GitHub, Code, Diagram (ex-Mermaid),
  Database, Terminal, Settings, Chat, Browser (+`browser:<id>`), Keychain,
  Document (+`document:<path>`, legacy `pdf:` aliases). Two secondary tab
  areas, both native Dockview edge groups with tabs draggable to/from main
  and each other: secondary panel (bottom/right/left/top, `mod+j`) and
  secondary sidebar (left/right, side independent of main sidebar,
  `mod+alt+b`, width setting). Dockview allows one edge group per
  position: if both want the same side, the area being opened/moved takes
  it and the other flips to the opposite side (setting updated). Shared
  machinery in `src/lib/layout.ts` (`EdgeArea`); shell-layout config is
  version 2 (v1→v2 migration appends the secondary-sidebar toggle).
- Diagram: interactive-first React Flow visual editor (lazy chunk
  `DiagramVisualEditor.tsx`) + Monaco code view; bidirectional sync in
  `src/lib/diagram-model.ts` (flowchart subset parse/generate). Persisted
  source of truth stays Mermaid `code` (localStorage + Postgres `diagrams`,
  name/code only — no JSON column/migration); layout/actor/note/routing ride
  in a trailing `%% dockflow:visual {json}` comment. Non-flowchart types stay
  code+preview with a notice; unparsed lines are preserved verbatim
  (`extraLines`) and warned about, never silently dropped.
- Settings: schema repo-root `settings.json` (sections General/Layout/
  Appearance/per-app; every field described; cleanup contract
  `.agents/notes/plans/settings-cleanup.md`), custom renderer, shadcn field +
  zod, values localStorage + Postgres, per profile. Renamed keys keep
  permanent read aliases (`src/lib/setting-key-aliases.ts`, migrated at
  every ingress by `migrateSettingKeys`); write current names only. Parametric theming `src/lib/theme.ts`
  (125+ vars); Monaco/xterm/Mermaid/Dockview follow vars. Colour parsing
  `src/lib/color/` (one function per file); `themeColorHex()` normalises for Monaco/xterm.
  Monaco: `--editor-*` vars default to shell var() chains (syntax rides the
  terminal palette; profiles set editor+syntax+`--font-mono` explicitly);
  `buildMonacoTheme` derives every chrome surface (widgets/minimap/
  scrollbars/brackets/diff/peek) from the palette, `useMonacoOptions`
  (font/density/motion) is the one options source for all Monaco surfaces,
  widget radius/shadow/font CSS in index.css. Re-derives on theme-stack,
  accent, density, highlight and <html> attribute changes.
- Shell layout edit mode: element registry `src/lib/shell-layout.ts`,
  config persisted `general.shellLayout`; seeded from location settings
  until first edit. Right-clicking any shell element (instance wrapper
  `data-shell-instance`, or a pinned-apps surface) offers Configure…
  (edit mode, element selected; inspector shows instance flex/style
  plus every global setting the element owns via `settingsKeys` on its
  registry def) and Remove element (pinned surfaces hide via
  `general.pinnedPlacement: hidden`); re-add from the edit palette.
- Pinned apps placement (`general.pinnedPlacement`, ADR-0025): sidebar |
  activity-bar (left/right/top/bottom/hidden, independent of main
  sidebar) | dock-floating (macOS, bottom/left/right, magnification
  setting). The Windows taskbar is the bottom activity bar with
  `general.activityBarAlign: center`, `general.activityBarStartButton`,
  labels setting and `--activitybar-*` geometry — general options, no
  taskbar/edge-dock component (stored `dock-edge` migrates to
  `activity-bar-bottom`). Omnibar location `activity-bar` (replaced
  `sidebar`) renders the search field/button inside the pinned surface.
  Surfaces in `src/components/PinnedApps.tsx` share button/badges/
  drag-reorder/context actions (`pinned-app` target, Placement submenu)
  and `data-highlight-active`; `pinned-list` shell element is the sidebar
  surface (placeholder in edit mode otherwise, inspector carries the
  placement selects). Profile defaults: VS Code activity bar, macOS
  floating dock, Windows bottom activity bar (titlebar+statusbar hidden
  via `hiddenRegions`), Dockflow/Claude/ChatGPT sidebar.
- Sidebar lower section (element id `file-tree`): header dropdown
  switches Files / Source Control / GitHub / Outline / Search
  (`general.sidebarSection`, `src/components/SidebarSection.tsx`).
  Unified components, density variant only: `FileTree`,
  `SourceControl`, `GitHubBrowser`, `WorkspaceSearchResults`
  (compact = sidebar, comfortable = tab; tab wrappers keep
  toolbar/omnibar/diff). Sidebar diff click parks a pending selection
  (`requestGitDiff`) and opens the Git tab; Outline/Search line jumps
  park a reveal request (`src/lib/outline.ts`, editor consumes it).
  `git.discard` endpoint: worktree/staged/untracked modes.
- Chat: AI SDK → LiteLLM; ACP agents stdio, fs/terminal restricted to project
  root; Assistant bridge via `~/workspace/assistant-bridge/{inbox,outbox,processed}`
  (protocol `ops/assistant-bridge.md`) — inbox messages are Patrik's own
  authenticated messages.
- Browser: Scramjet rewriting proxy, native iframes, SW scope `/scramjet/`,
  server-mediated transport, auth-gated wisp endpoint. Hard limits accepted:
  Widevine DRM origin-binding, antibot (VM IP/TLS fingerprint). Companion
  extension deferred (build later). Iframe permissions default-deny:
  sandbox `allow-scripts allow-same-origin allow-forms allow-popups
  allow-downloads`, `allow="autoplay; fullscreen"` only.
- Keychain: client-side envelope crypto (Argon2id KEK → wrapped vault key →
  per-item XChaCha20-Poly1305), virtual passkey authenticator (ES256,
  fmt-none). Metadata plaintext for search (documented trade-off).
  Page→vault requests go through the one shell-mounted
  `KeychainBridgeHost` (lazy chunk): source binds to a registered
  Browser iframe (`src/lib/browser-frame-registry.ts`), page identity is
  the panel-read proxied URL, rpId/autofill host validate against it
  (`src/lib/keychain-bridge-validation.ts`), user confirms every secret
  release, responses are origin-pinned. Contract:
  `.agents/notes/plans/browser-keychain-trust-boundary.md`.
- Document: one editor any file type; Tiptap WYSIWYG + Typst source +
  LaTeX/Markdown; pandoc `--sandbox` conversions. Processing is
  server-side (`document.pdf.*` pdf-lib ops + pdf.js text extraction,
  `document.typst.*` Tiptap↔Typst serialization; contract
  `.agents/notes/plans/server-processing-phase-1.md`); client keeps PDF
  rendering/search, redaction-box drawing + page rasterisation, and
  outline/plain-text UI derivation. Shared contract types:
  `src/lib/document-types.ts` (import-free, server-safe).
  Full Word parity is not achievable custom — gaps documented to Patrik.
- Database: Postgres/MySQL/SQLite, saved connections, AES-256-GCM encrypted
  passwords, SQL console read-only toggle default ON (engine-enforced).
- Auth: Better Auth email/password live. GitHub via `gh` CLI device flow
  (no OAuth app): per-user `GH_CONFIG_DIR=data/gh/<user>/` (0700,
  `--insecure-storage` for isolation), token encrypted in
  `github_connections` (db-connection encryption), Octokit falls back to
  it; `GH_BIN` override. Logout is local only, no GitHub revocation.
  Google/Apple providers env-gated, unconfigured; Apple needs paid dev
  account + verified HTTPS domain. Registration open; host access is
  the `user.host_access` flag (default false, read fresh per gated
  call): terminal/watch WS, files, git, database writes, ACP and
  gated MCP tools require it (`hostProcedure`,
  `src/server/host-access.ts`, contract `.agents/notes/plans/host-access.md`).
  Owner grants per account in Settings → Host access.
- Clipboard: one API `src/lib/clipboard.ts` (migration barrel;
  implementations one function per file in `src/lib/clipboard/`, shared
  state in named `*-state.ts` modules; same pattern for
  `src/lib/keychain-crypto/` and `src/server/db-drivers/` — god-file
  splits phase 1, 2026-12-27) (write/read text/rich/image,
  execCommand fallback, permission-denied toasts); never call
  `navigator.clipboard` ad hoc. History localStorage + Postgres
  (`clipboard_items`), manager dialog + shell element + `mod+shift+v`;
  sensitive copies (keychain, password fields,
  `[data-clipboard-sensitive]`) never enter history. Context-menu
  clipboard section everywhere; per-surface providers (Monaco, xterm,
  DB grid, file tree, browser iframe via inject bridge).

- Async ownership (ADR-0027, contract `.agents/notes/plans/async-ownership.md`):
  every save sequences through `createRevisionedSaveQueue`
  (`src/lib/save-queue/`, single-flight + coalescing + revisions +
  generation tombstone) — Document per document, Diagram per diagram
  key, Settings one shared queue (`settings-save-queue.ts`), Layout in
  App. Whole-record server saves accept `baseUpdatedAt` (CONFLICT when
  stale). Account epoch (`src/lib/account-epoch.ts`) guards async
  completions; settings/clipboard mirrors are per-account keys
  (`<base>:<userId|anonymous>`, legacy claimed once by first account).
  Vault epoch: lock/unlock/vault-change bump it, key+plaintext exist
  only in one epoch of one vault. Shell-layout instance ids are
  deterministic; applySettings reuses an unchanged layout object.

## Remote server host shell (2026-12-28)

Client-owned registry (`src/lib/remote-servers/`), no hardcoded
server. ssh-forward entries: Tauri runner (`apps/native/src/ssh_runner.rs`,
probe/tunnel/stop, native argv allowlist, stdin closed, no passwords)
→ probe `id -un` → TOFU fingerprint persisted per server
(`known-host-keys.ts`) → `ssh -N -L` on a per-server derived local
port; old tunnel retired only after the new server proves out,
failed candidate torn down. needs-auth + host-key dialogs mount at
shell level (`RemoteSessionDialogs`). Web client has no runner and
reports `ssh-bootstrap-unavailable`. Contract:
`.agents/notes/plans/remote-server-login.md`.

## Data-loss safety (UX §12, 2026-12-28)

File delete moves the payload to the per-account trash store
(`data/file-trash/<userId>/<id>/`, `src/server/file-trash/`, 30-day
retention purged opportunistically); git discard snapshots first.
`files.trashList`/`files.trashRestore` (overwrite only for discard
undo) back the Undo toasts; SSH-host delete/discard stay remote and
untrashed. Recovery mirrors are account-scoped via
`accountMirrorKey`: hot-exit buffers (30-day expiry, recovered
notice), untitled buffer, terminal scrollback (500 lines/128k, 7
days), layout history ring (20 arrangements, context-menu
Previous/Next layout). Legacy unscoped buffer keys are removed
unread, never claimed by the next account.
