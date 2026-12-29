# Sheet slice 22 — Review: Comments, Notes, Statistics, Accessibility

Parity section: Review (8 of 21 items). Stacked on slice 21 (PR #135);
PR into dev.

## Contract

- Model (workbook level, preserved across Univer snapshots as extras):
  `comments` threaded comments (id, sheetId, A1 ref, resolved, createdAt,
  messages with author/text/createdAt/@mentions parsed server-side),
  `notes` legacy notes (id, sheetId, ref, author, text, visible,
  width/height), `review` settings (showComments, showNotes,
  showIndicators). Charts gain `altText`.
- Server `packages/server/src/sheet-review.ts`, procedures auto-project as MCP:
  addComment / replyComment / editCommentMessage / deleteComment /
  setCommentResolved, addNote / editNote / deleteNote /
  convertNoteToComment (all notes or one), commentNavigation
  (previous/next across sheets in sheet order, wraps),
  workbookStatistics (sheets, hidden sheets, cells, formulas, numbers,
  text, booleans, errors, merged ranges, tables, charts, comments,
  notes, defined names, hyperlinks, validations, conditional formats,
  words), reviewAccessibility (existing checker + chart-missing-alt-text
  + reading-order list), setChartAltText, setReviewSettings.
- Sidebar Review section: statistics grid, accessibility findings with
  severity, comments pane (add/reply/resolve/reopen/delete, prev/next,
  @mention display), notes (add/edit/delete/convert, show/hide toggles).
  EN/CS/SK strings; whats-new; parity; PLAN row; requests log.
- Unit tests: thread lifecycle, mentions, navigation wrap, note
  conversion, statistics counts, accessibility alt-text finding.

## Honest limits

Grid-embedded comment/note indicators and popups are Univer-surface
work; the sidebar pane is the surface, settings persist. xlsx
threaded-comment/note round-trip not in this slice. Spelling,
thesaurus, translate and Smart Lookup need a dictionary/service
dependency decision from the maintainer — left open, not faked. Protection and
co-authoring presence are their own sections.
