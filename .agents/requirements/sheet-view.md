# Sheet requirements — View: Workbook Views, Show, Zoom, Window <!-- req:sheet-view-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-view-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(View). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Contract <!-- req:sheet-view-0003 -->

- Model (workbook level, preserved across Univer snapshots as extras): <!-- req:sheet-view-0004 -->
  `view` settings (mode normal/pageBreakPreview/pageLayout, active
  sheet + selection, ruler/formula-bar/navigation-pane toggles, full
  screen, Focus Cell + colour, per-sheet zoom map, per-sheet split
  panes, active custom/sheet view/window ids), `customViews` (name,
  sheet, mode, zoom, selection, gridlines/headings/formula-bar,
  optional print-settings snapshot, optional hidden rows/columns +
  AutoFilter snapshot), `sheetViews` (name, sheet, temporary flag,
  zoom, selection, AutoFilter snapshot, creator), `windows` (title,
  sheet, mode, zoom, hidden, percent rect, side-by-side +
  synchronous scrolling). Freeze panes reuse the existing per-sheet
  `freeze` field (xlsx round-trip already).
- Server `packages/server/src/sheet-view.ts`, procedures auto-project as MCP: <!-- req:sheet-view-0005 -->
  setViewMode, setViewToggles (ruler, formula bar, navigation pane,
  gridlines/headings synced into pageSetup, full screen, Focus Cell),
  setZoom (10–400), zoomToSelection (fits range pixel size from
  column widths/row heights into a viewport), freezePanes (top row /
  first column / custom at cell / unfreeze), splitWindow /
  removeSplit, addCustomView / showCustomView / deleteCustomView,
  createSheetView / renameSheetView / applySheetView / exitSheetView
  (temporary views drop on exit unless kept) / keepSheetView /
  deleteSheetView, newWindow / arrangeWindows (tiled, horizontal,
  vertical, cascade percent rects) / setWindowHidden / switchWindow /
  setSideBySide / resetWindowPosition, pageBreakPreview (page list
  from print area or used range + manual row/column breaks + page
  order), navigationPane (sheets, defined names, tables, charts),
  selectionSummary (count/numbers/sum/average/min/max for the status
  bar), exportWorkspace / importWorkspace (legacy Save Workspace).
- xlsx: sheet view zoom (`zoomScale`) and view mode <!-- req:sheet-view-0006 -->
  (normal/pageBreakPreview/pageLayout) round-trip with the existing
  gridlines/headings/freeze view element.
- Sidebar View section: mode buttons, Show toggles, zoom slider + <!-- req:sheet-view-0007 -->
  percent + 100% + Zoom to Selection, freeze/split controls, custom
  views, sheet views, windows with arrange, navigation pane list,
  page-break preview pages, selection summary. Ctrl+mouse-wheel over
  the grid zooms. Full Screen uses the browser fullscreen API.
  EN/CS/SK strings; whats-new; parity; PLAN row; requests log.
- Unit tests: zoom clamp + zoom-to-selection fit, freeze variants, <!-- req:sheet-view-0008 -->
  custom view capture/restore (hidden rows, filter, print settings),
  sheet view temporary exit/keep, window arrange rects + side-by-side
  reset, page-break preview paging in both page orders, selection
  summary, workspace export/import round-trip.

## Honest limits <!-- req:sheet-view-0009 -->

Grid-embedded rendering of rulers, Focus Cell crosshair, split <!-- req:sheet-view-0010 -->
splitters, page-break shading and multi-window tiling is Univer /
shell-surface work; the persisted model, server transforms and
sidebar surface are real, and zoom/freeze/gridlines/headings already
round-trip through xlsx. Macros view entry stays with Automate.
