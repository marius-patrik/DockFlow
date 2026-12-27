# Plan + contract: Slide §3.4 Comments + §3.5 Text (slice 13)

Status: built (2026-12-27), merge-pending stacked on slice 12.
Parity 132 checked / 464 open. No new dependencies, no profile
special cases.

## Scope

- Comments: new comment on slide / selected object / text range
  (anchor = slide, shape id, or shape id + character range); thread
  reply, resolve/reopen, delete; author + timestamps; open/resolved
  counts per slide and deck. Stored on the slide, defaulted so old
  decks parse unchanged.
- Text Box: horizontal / vertical (stacked) text box insert.
- Header & Footer: slide date/time (fixed text or auto-update with
  format + language), footer text, slide number, don't show on title
  slide; notes/handouts variants (header, date, footer, page number)
  recorded on the deck and applied by print/handout export paths.
- WordArt: style gallery (fill/outline/shadow/glow/reflection/
  transform presets as data) applied to a text shape; style id stored
  on the shape so it re-applies and round-trips as formatted text.
- Date & Time insert: fixed vs auto-update field shape, format
  catalogue, calendar type (Gregorian / Buddhist / Hijri via Intl),
  language (en/cs/sk + BCP-47 passthrough).
- Slide Number placeholder: field shape rendering the live slide
  number (and total), updating as slides move.
- Object (OLE): insert embedded/linked object record — create new /
  from file, icon display, program id; recorded and reported, never
  executed (security, same rule as action settings).
- Equation: built-in gallery (area, binomial, expansion, Fourier,
  Pythagorean, quadratic, Taylor, trig identity…), insert new
  equation shape; structure palette (fractions, scripts, radicals,
  integrals, sums, matrices, accents, limits, operators, brackets,
  functions) inserting linear-format templates; linear → professional
  conversion (Unicode math rendering: superscripts, fractions as
  ⁄, radicals, Greek, operators); ink equation recognition is
  status-only (needs a recogniser dependency decision).
- Symbol dialog data: font choice, subset catalogue (Latin, Greek,
  math operators, arrows, currency, punctuation…), character code
  lookup/insert, recent symbols.
- Emoji / special characters: categorised picker data with search
  (diacritics-folded), insert into selected text shape or new box.

## Model

All additions defaulted: slide `comments[]` (thread: id, anchor
kind/shapeId/range, author, body, createdAt, resolved, replies[]);
shape fields `wordArtStyle`, `fieldKind` (none/dateTime/slideNumber/
slideTotal), `fieldFormat`, `fieldCalendar`, `fieldLanguage`,
`fieldAutoUpdate`, `equationLinear`, `oleProgram`, `oleSource`,
`oleDisplayAsIcon`; deck `headerFooter` object (slide + notes/handout
variants, don't-show-on-title).

## Engine / server / panel

Pure engine `src/lib/slide-comments-text.ts` (comment operations,
WordArt catalogue + apply, date/time formats + field rendering,
equation gallery/structures + linear→professional, symbol subsets +
code lookup + recents, emoji catalogue + search, OLE verdict,
header/footer resolution per slide).
Server procedures (auto-MCP): `presentations.commentsTextCatalogue`,
`commentOp`, `insertTextObject`, `fieldRender`.
Panel: Comments & Text inspector section. EN/CS/SK strings.

## Verification

Unit tests for engine; slide-smoke checks (comment thread lifecycle,
WordArt/equation/field shapes survive deck parse + PPTX export);
Biome on touched files; bun-build section + server. Full
tsc/headless under parallel load is integration debt.
