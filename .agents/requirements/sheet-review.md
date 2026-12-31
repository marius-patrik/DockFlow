# Sheet requirements — Review: Comments, Notes, Statistics, Accessibility <!-- req:sheet-review-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-review-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Review). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Contract <!-- req:sheet-review-0003 -->

- Model (workbook level, preserved across Univer snapshots as extras): <!-- req:sheet-review-0004 -->
  `comments` threaded comments (id, sheetId, A1 ref, resolved, createdAt,
  messages with author/text/createdAt/@mentions parsed server-side),
  `notes` legacy notes (id, sheetId, ref, author, text, visible,
  width/height), `review` settings (showComments, showNotes,
  showIndicators). Charts gain `altText`.
- Server `packages/server/src/sheet-review.ts`, procedures auto-project as MCP: <!-- req:sheet-review-0005 -->
  addComment / replyComment / editCommentMessage / deleteComment /
  setCommentResolved, addNote / editNote / deleteNote /
  convertNoteToComment (all notes or one), commentNavigation
  (previous/next across sheets in sheet order, wraps),
  workbookStatistics (sheets, hidden sheets, cells, formulas, numbers,
  text, booleans, errors, merged ranges, tables, charts, comments,
  notes, defined names, hyperlinks, validations, conditional formats,
  words), reviewAccessibility (existing checker + chart-missing-alt-text
  + reading-order list), setChartAltText, setReviewSettings. <!-- req:sheet-review-0006 -->
- Sidebar Review section: statistics grid, accessibility findings with <!-- req:sheet-review-0007 -->
  severity, comments pane (add/reply/resolve/reopen/delete, prev/next,
  @mention display), notes (add/edit/delete/convert, show/hide toggles).
  EN/CS/SK strings; whats-new; parity; PLAN row; requests log.
- Unit tests: thread lifecycle, mentions, navigation wrap, note <!-- req:sheet-review-0008 -->
  conversion, statistics counts, accessibility alt-text finding.

## Honest limits <!-- req:sheet-review-0009 -->

Grid-embedded comment/note indicators and popups are Univer-surface <!-- req:sheet-review-0010 -->
work; the sidebar pane is the surface, settings persist. xlsx
threaded-comment/note round-trip not in this slice. Spelling,
thesaurus, translate and Smart Lookup need a dictionary/service
dependency decision from the maintainer — left open, not faked. Protection and
co-authoring presence are their own sections.
