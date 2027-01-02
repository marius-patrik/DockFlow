# Decisions

> Self-maintaining: add a new numbered ADR in the same change as any
> architecture or governance decision, from
> `.agents/templates/adr.md`. Status vocabulary: `Proposed`,
> `Accepted <date>`, `Superseded by ADR-<nnnn> (<date>)`. An
> amendment changes part of a decision whose premise still stands
> and carries a dated Amendment section; a change that replaces
> the premise supersedes — a new ADR, the old one marked and
> linked, never rewritten. Governance decisions live here as ADRs
> when they set a rule, with the rule itself defined once in its
> skill or in `.agents/AGENTS.md` and the ADR recording why.
> ADR-0036 (stack-child queue guard) and ADR-0037 (DIY batch-train
> merge queue) state premises the book-merge model replaced:
> landing is defined in `.agents/skills/book-merge.md`, and those
> ADRs are superseded in premise until their bodies are amended
> or superseded in their own change. ADR-0033 was never issued
> (numbering gap, no file). The list below is generated from this
> directory (`bun run docs:index`, checked in verify's docs
> shard); do not hand-edit between the markers.

<!-- generated-index:start -->

- [ADR-0001: Tauri for desktop, never Electron](0001-tauri-not-electron.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0002: Plain PostgreSQL, not Supabase](0002-plain-postgres-not-supabase.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0003: Dockview for the dockable workspace](0003-dockview-layout.md) — Accepted 2026-12-27
- [ADR-0004: Better Auth for authentication](0004-better-auth.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0005: tRPC + TanStack Query API layer](0005-trpc-api.md) — Accepted 2026-12-27
- [ADR-0006: shadcn/ui on Base UI (Nova), Tailwind 4](0006-shadcn-base-ui.md) — Accepted 2026-12-27
- [ADR-0007: Hook/contribution systems; content-only panels](0007-hook-contribution-systems.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0008: Omnibar as a contribution system](0008-omnibar-contributions.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0009: Unified chrome + single spacing token](0009-unified-chrome-spacing-token.md) — Accepted 2026-12-27
- [ADR-0010: Tab style = shape only; highlight style = active indication](0010-tab-shape-vs-highlight.md) — Accepted 2026-12-27
- [ADR-0011: LiteLLM gateway for model providers](0011-litellm-gateway.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0012: ACP for coding agents](0012-acp-agents.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0013: Assistant bridge via file mailbox](0013-assistant-bridge.md) — Superseded by ADR-0040 (2026-12-31) — amended 2026-12-29
- [ADR-0014: Scramjet proxy browser; companion extension deferred](0014-scramjet-browser-deferred-extension.md) — Accepted 2026-12-27
- [ADR-0015: Keychain: client-side envelope crypto + virtual passkey authenticator](0015-keychain-client-crypto-virtual-authenticator.md) — Accepted 2026-12-27
- [ADR-0016: Document: Tiptap + Typst backend + pandoc/LaTeX](0016-document-tiptap-typst-pandoc.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0017: Everything through the server; client frontend only](0017-server-processing-client-frontend.md) — Accepted 2026-12-27
- [ADR-0018: GitHub login via OAuth only](0018-github-gh-device-flow.md) — Accepted 2026-12-27; amended 2026-12-29 and 2026-12-31 (the 2026-12-31 amendment below is the current decision and supersedes the `gh` CLI and PAT login paths) — amended 2026-12-31
- [ADR-0019: Preferences/Appearance: settings schema + custom renderer](0019-settings-schema-custom-renderer.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0020: Unified clipboard system + history manager](0020-clipboard-system.md) — Accepted 2026-12-27
- [ADR-0021: Interactive Diagram editor on React Flow](0021-interactive-diagram-react-flow.md) — Accepted 2026-12-27
- [ADR-0022: Office parity via exhaustive checklists](0022-parity-checklists.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0023: Secondary sidebar as a second Dockview edge area](0023-secondary-sidebar-edge-area.md) — Accepted 2026-12-27
- [ADR-0024: Stacking themes and profile folders](0024-stacking-themes-profiles.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0025: Pinned apps placement (sidebar / activity bar / docks)](0025-pinned-apps-placement.md) — Accepted 2026-12-27
- [ADR-0026: Global toolbar in the titlebar, driven by focused target](0026-global-toolbar-focused-target.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0027: Async ownership — revisioned save queue, account epoch, vault epoch](0027-async-ownership-save-queue-account-epoch.md) — Accepted 2026-12-27
- [ADR-0028: Entire app API exposed as MCP](0028-entire-app-api-as-mcp.md) — Accepted 2026-12-27 — amended 2026-12-29
- [ADR-0029: CAD kernel — server-native OpenCascade worker](0029-cad-occt-kernel-worker.md) — Accepted 2026-12-27 (the maintainer chose the recommended Fusion stack: OpenCascade native + planegcs solver + CalculiX; three.js viewport)
- [ADR-0030: Context bus + create-PR loop](0030-context-bus-create-pr-loop.md) — Accepted 2026-12-27
- [ADR-0031: One server-side LSP host for editor and agents](0031-lsp-host-editor-and-agents.md) — Accepted 2026-12-27 (the maintainer approved native MonacoLspClient + `vscode-languageserver-protocol` types; slice 0+1 building)
- [ADR-0032: Managed tailscaled per account, Remote tab](0032-managed-tailscaled-remote-tab.md) — Accepted (Decision: full Tailscale client in the app, merged with remote host management into a Remote tab, so anyone using Dockflow can open it on any of their Tailscale devices)
- [ADR-0034: Text-safe foreground vars and shared type/icon scales](0034-verify-gate-text-safe-foregrounds.md) — Accepted 2026-12-28 — amended 2026-12-29
- [ADR-0035: CI Verify environment parity and icon resolution](0035-ci-verify-environment-and-icon-resolution.md) — Accepted 2026-12-28 — amended 2026-12-29
- [ADR-0036: CI desktop runner pool and stack-child queue guard](0036-ci-desktop-pool-stack-child-queue.md) — Accepted 2026-12-28 — amended 2026-12-29
- [ADR-0037: Merge queue = DIY batch train, policy-encoded triggers](0037-merge-queue-diy-batch-train.md) — Superseded 2027-01-02 by the book-PR landing model (.agents/skills/book-merge.md, issue #1973); the DIY batch train scripts are retired — amended 2026-12-29
- [ADR-0038: Stryker mutation testing on critical modules](0038-stryker-mutation-testing.md) — Accepted — maintainer approved the dependency 2026-12-30; `@stryker-mutator/core` is a root devDependency (installed 10.3.0, `^10.3.0` in `package.json`)
- [ADR-0039: outbox_deliveries tenant FK = MATCH SIMPLE composite + retained event FK](0039-outbox-deliveries-match-simple-dual-fk.md) — Accepted 2026-12-30
- [ADR-0040: Assistant over the direct API, no file mailbox](0040-assistant-direct-api.md) — Accepted 2026-12-31

<!-- generated-index:end -->
