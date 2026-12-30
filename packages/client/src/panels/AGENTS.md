# packages/client/src/panels — agent notes

Root rules: [`../../../../.agents/AGENTS.md`](../../../../.agents/AGENTS.md) (binding).
This file adds only panel-local gotchas; keep it short.

Form follows function.

- Panels are content-focused: no secondary headers/toolbars inside panels by default; actions register with the global toolbar / context-menu / omnibar / keybinding hook systems. Sidebars, composers, find bars, canvas palettes+inspectors are content and stay in-panel.
- Every panel surface is ultracustomizable through the shared systems (theme vars, spacing token, highlight style, context targets) — no profile special-case components, no hardcoded palette colours or arbitrary px (zero-defect CI gates).
- Server processing, client frontend: heavy work (calc, parsing, conversion, search, rendering pipelines) runs server-side behind tRPC; the panel renders and holds UI state. New procedures auto-project as MCP tools with the same gates.
- Parity boxes in `.agents/notes/requirements/` flip only after verification; compound boxes stay unchecked by convention where noted. Docs, PRD and what's-new (`packages/client/src/lib/help/whats-new/`) update in the same change.
- Empty/loading/error states, form-error summaries (never a silently disabled submit), reduced motion, and EN/CS/SK strings are part of done, not polish-later.
- Check after landing: the serving host auto-updates to `dev` (client-only via HMR; API restart and `db:push` are classified automatically, `.dev/scripts/classify-update.ts`) — hard-reload, open the panel, exercise the new surface, confirm `curl -s http://127.0.0.1:5173/api/health` on the serving host.
- Render reads are pure: sidebar sections call `snapshot()` during render, so snapshot failures notify via deferred deduped notice (`plugins/sheet/functions/create-deferred-notice.ts`, panel in `plugins/sheet/components/SheetPanel.tsx`), never a synchronous toast. Embedded React roots (Univer) dispose deferred past the commit (`queueMicrotask`), never synchronously in effect cleanup.
