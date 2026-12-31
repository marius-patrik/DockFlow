# Document requirements — Review (§9) <!-- req:document-review-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-review-0002 -->
parity state and open clauses live in [document.md](document.md)
(§9 Review). No profile special cases.

No new dependencies; no profile special cases. <!-- req:document-review-0003 -->

- Shared engine `packages/client/src/lib/document/review.ts`: word-count statistics, <!-- req:document-review-0004 -->
  thesaurus lookup, threaded-comment model (reply/resolve/reopen/delete/
  like/@mentions, prev/next), revision model (insert/delete/format/move,
  accept/reject single/all, markup display modes + filters, reviewing-pane
  summary), document compare (word diff → revisions) and combine,
  proofing options + custom/exclude dictionaries filtering, restrict-
  editing (protect) model and `canEdit` verdicts.
- Persistence: comments and revisions are marks in the document JSON <!-- req:document-review-0005 -->
  (`comment`, `revision`), so they save/sync with the document.
  Track-changes typing marks inserted text; Backspace marks deletion.
- Server `document.review.*` (auto-MCP): catalogue, wordCount, thesaurus, <!-- req:document-review-0006 -->
  comments, revisions, compare, protect.
- Panel: Review bar (toolbar Review submenu, Ctrl+Alt+M new comment, <!-- req:document-review-0007 -->
  Ctrl+Shift+E track changes, Shift+F7 thesaurus) with word count,
  thesaurus, comments, tracking/reviewing pane, compare, protect and
  proofing-dictionary sections. EN/CS/SK.
- Formatting restrictions engine `packages/client/src/lib/document/formatting-restrictions.ts`: <!-- req:document-review-0008 -->
  allowed-style presets/verdicts, theme and Quick Style Set switch
  blocks, AutoFormat override, named validation and an enforcement
  plan naming in-use styles to strip; writes through to protect
  `allowedStyles`. Pane UI and editor enforcement remain open (§9).
- Honest partials: format-revision reject does not restore prior marks; <!-- req:document-review-0009 -->
  compare is word-level (no table/header/footnote structure); protect is
  an editing gate in the client, not encryption; thesaurus is a built-in
  core vocabulary, not a full lexical database; read-aloud/translate and
  ML grammar remain open.
