# Document Insert > Links (Word parity §3)

Status: implemented 2026-12-27. Contract for the Links section of
`.agents/notes/requirements/document.md` §3 (hyperlink, bookmark, cross-reference).
No new dependencies: the link mark is `@tiptap/extension-link`
(already a direct dependency, previously reached through StarterKit).

## Engine — `packages/client/src/lib/document/links.ts` (pure, no tiptap imports)

Shared by the editor Links bar and the server `document.insert.*`
procedures (auto-MCP), same pattern as `insert-pages.ts`. Document
extraction operates on the Tiptap JSON shape (`TiptapNode`).

- `HYPERLINK_KINDS` — `web` / `email` / `file` / `place` (place in
  this document), Word's four Insert Hyperlink targets.
- `normalizeHyperlink(input)` — trust boundary. Input
  `{ kind?, address, displayText?, tooltip?, targetFrame? }`, output
  `{ ok, kind, href, displayText, tooltip, target, error }`:
  - web: bare domains gain `https://`; only http/https/ftp survive,
    `javascript:`/`data:`/`vbscript:` are refused with a plain error.
  - email: `mailto:` href, optional `?subject=` from `subject`.
  - file: Windows paths (`C:\…`) become `file:///C:/…`, POSIX absolute
    paths `file://…`, relative paths stay relative (Word relative
    links); spaces and non-ASCII are percent-encoded per segment.
  - place: bookmark name or heading slug, href `#name`.
  - `targetFrame`: `_self` / `_blank` / `_parent` / `_top` or a named
    frame (sanitised); tooltip (ScreenTip) capped at 300 chars.
- `classifyHref(href)` / `isSafeHref(href)` — kind detection and the
  scheme allowlist used by Ctrl+click follow.
- `findAutoLink(text)` — trailing URL/email in typed text (the
  auto-hyperlink candidate; the editor's link extension autolinks as
  you type and on paste, the engine is the shared definition).
- Bookmarks: `validateBookmarkName` (Word rules: begins with a letter
  or `_`, then letters/digits/underscore, max 40, no spaces),
  `suggestBookmarkName(text)`, `isHiddenBookmark` (`_` prefix),
  `sortBookmarks(list, 'name' | 'location')`.
- Extraction over Tiptap JSON: `collectBookmarks` (explicit
  `bookmark` inline nodes), `collectHeadings` (level, text, deduped
  slug), `collectHyperlinks`, and `collectCrossReferenceTargets` —
  heading / bookmark / footnote / endnote / equation / figure
  (image, numbered, alt text) / table (numbered, first-cell text) /
  numbered item (ordered-list items), each with a stable anchor id,
  label, text and document order.
- `crossReferenceDisplay(target, mode, insertOrder?)` — Word's
  insert-reference-to modes: `full`, `label-number`, `text-only`,
  `above-below` (relative position from document order).

## Document model

- Link mark: custom `DocumentLink` extension
  (`packages/client/src/components/document/link-extension.ts`) extending
  `@tiptap/extension-link` with a `title` attribute (ScreenTip
  tooltip); `href` / `target` / `rel` keep the stock attributes.
  StarterKit's built-in link is disabled in favour of it.
  `openOnClick: false` (Ctrl+click follows, Word behaviour),
  `autolink: true`, `linkOnPaste: true`.
- Bookmark: inline atom node `bookmark`
  (`packages/client/src/components/document/bookmark-extension.ts`), `name`
  attribute, `data-bookmark` in HTML, a visible marker in the editor
  (hidden bookmarks render without the marker). Go To > Bookmark
  finds explicit bookmarks as well as headings.
- Typst: `#link("url")[text]` for external hrefs (tooltip rides a
  `/* link-title: … */` marker), `#link(<name>)[text]` for `#place`
  hrefs; bookmarks emit `#metadata(none) <name>`; headings emit a
  `<slug>` label so place/cross-reference links resolve in PDF.
  The Typst parser restores link title, bookmark nodes and heading
  labels (labels are derived from heading text, so they need no
  stored state).

## Server — `document.insert.*` (protected, zod-bounded, auto-MCP)

- `hyperlink` — normalize a hyperlink input (agents build links with
  the identical engine the UI runs).
- `bookmarks` — validate/suggest a bookmark name + sort a list.
- `crossReferences` — targets extracted from a supplied Tiptap
  document JSON, with display text per mode.

## UI — `packages/client/src/components/document/DocumentLinksBar.tsx`

Transient bar (find/insert-bar pattern, no in-panel toolbar),
replacing the previous one-field link popover. Opened by the Link
toolbar action, Insert > Hyperlink / Bookmark / Cross-reference,
and editor-scoped Ctrl+K (the shell palette keeps Cmd+K elsewhere).

- Hyperlink tab: kind picker (web/email/file/place), address (place
  offers the document's bookmarks + headings), display text,
  tooltip (ScreenTip), target frame; Apply inserts or edits the
  link on the selection (empty selection inserts the display text),
  Remove link unsets it. Validation errors are stated plainly.
- Bookmark tab: name field (suggested from the selection), Add
  (re-adding an existing name moves it, Word behaviour), list with
  hidden-bookmark toggle, sort by name/location, Go to, Delete.
- Cross-reference tab: reference type, target list, insert-as mode,
  insert-as-hyperlink toggle; Insert places the reference text at
  the cursor (linked to the target anchor when requested).
- Ctrl+click a link follows it: `#place` scrolls to the bookmark or
  heading, external hrefs open in the target frame.
