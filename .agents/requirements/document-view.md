# Document requirements — View (§10) <!-- req:document-view-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-view-0002 -->
parity state and open clauses live in [document.md](document.md)
(§10 View). No profile special cases.

No new dependencies; no profile special cases. <!-- req:document-view-0003 -->

- Shared engine `packages/client/src/lib/document/view.ts`: view settings model <!-- req:document-view-0004 -->
  (junk-tolerant normalisation) covering modes (print, read, web,
  outline, draft, focus, immersive), page dark mode, rulers, gridlines
  (spacing/origin/snap), navigation pane (headings/pages/results),
  zoom fit modes, split view, status-bar items, browse-object kinds;
  pure helpers for zoom-fit maths, ruler ticks, outline extraction /
  promote-demote / move / collapse visibility, navigation search,
  immersive-reader text transforms (syllable split, parts-of-speech
  heuristic), status statistics and browse-object targets.
- Persistence: view settings are per-client presentation state in <!-- req:document-view-0005 -->
  localStorage (`dockflow-document-view`), never written into the
  document JSON, so switching views cannot dirty or reformat content.
- Server `document.view.*` (auto-MCP): catalogue, normalize, zoomFit, <!-- req:document-view-0006 -->
  outline, navigation, immersive, status.
- Panel: View bar (toolbar View submenu) with mode picker, show <!-- req:document-view-0007 -->
  toggles, grid settings, navigation pane, zoom dialog controls,
  immersive options, split toggle and status-bar item toggles; the
  editor surface applies mode/ruler/grid/dark-page/focus styling,
  Ctrl+wheel zoom, and a status strip with view buttons + zoom.
  EN/CS/SK.
- Honest partials: pagination is the existing single page surface <!-- req:document-view-0008 -->
  (page count is estimated from content height, page thumbnails are
  heading-anchored previews, not rendered page images); read-aloud in
  immersive uses the browser speech synthesiser when present;
  new-window/arrange/side-by-side map to Dockflow panels (split view
  is an in-panel second read pane over the same document); macros and
  SharePoint properties stay status-only (§20 / no SharePoint).
