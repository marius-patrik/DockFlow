# Document requirements — Insert > Symbols

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(§3 Symbols). No profile special cases.

No new dependencies, no profile special cases.

## Engine — `packages/client/src/lib/document/symbols.ts` (pure)

- `SYMBOL_FONTS` — font choices as data (normal text, serif, Symbol,
  Wingdings-style dingbats, emoji); each carries the CSS family stack
  the picker grid and the inserted run use.
- `SYMBOL_SUBSETS` + `symbolCatalogue()` — Unicode subsets (Latin-1,
  Latin Extended-A, Greek, Cyrillic, punctuation, currency, letterlike,
  arrows, mathematical operators, technical, geometric, dingbats,
  misc symbols) generated from codepoint ranges; curated names for
  common glyphs, `U+XXXX` names otherwise. Controls and unassigned
  gaps in a range are excluded by the range tables.
- `searchSymbols(query, {font, subset})` — diacritics-folded search by
  name, character, or hex codepoint (`00A9`, `U+00A9`).
- `SPECIAL_CHARACTERS` — Word's Special Characters tab as data:
  character, name, keyboard shortcut label, AutoCorrect sequence.
- `EMOJI_CATEGORIES` + `searchEmoji(query)` — categorised emoji picker
  data with names.
- `pushRecentSymbol(recent, char)` — recently-used list, deduped,
  capped at 24, junk-tolerant (`normalizeRecentSymbols`).
- AutoCorrect assignment: `assignSymbolAutoCorrect(options, sequence,
  char)` merges into the existing `AutoCorrectOptions.replacements`
  (the §2 Editing store), validating the sequence; the as-you-type
  hook then expands it like any built-in replacement.
- Equations: `EQUATION_GALLERY` presets (quadratic formula, fraction,
  square root, integral, summation, product, limit, matrix, binomial,
  Euler's identity) as linear source; `normalizeEquation(value)`
  junk-repairs `{source, display}`; `equationPreview(source)` renders
  a Unicode preview (`\frac{a}{b}` → `(a)/(b)`, greek/operator names,
  super/subscripts); `equationTypst(source)` converts linear source
  to Typst math (`frac(a, b)`, `sqrt(x)`, `sum_(i=1)^n`, greek names).
- Ink equation: `recognizeInkEquation(strokes)` — $1-style template
  matching over normalised point clouds for `+ − = × ÷ √ π ∞ α β ∑ ∫
  ( )` and digits; returns ranked candidates with scores. Strokes are
  `{x, y}[]` per pen-down stroke; multi-stroke glyphs (`=`, `+`, `×`,
  `÷`) match on the merged cloud.

## Model

Equation is an inline atom node `equation` (attrs `source`,
`display`), rendered as a styled span carrying the Unicode preview;
`data-equation` / `data-equation-display` in HTML. Cross-reference
target extraction already counts `equation` nodes (§3 Links), so
inserted equations become referenceable immediately. Symbols, special
characters and emoji insert as plain text (with the chosen font
family applied as a character-format mark when a symbol font is
picked, matching Word).

## Typst round-trip

Serializer emits `#metadata("dockflow-equation:<uri-encoded json>")
$<typst math>$` (display equations use `$ … $` block spacing);
the inline parser restores the atom from the metadata marker and
consumes the math span. Plain `$…$` typed in Typst source parses to
an equation whose source is the math text.

## Server — auto-MCP

- `document.insert.symbolCatalogue` — fonts, subsets, special
  characters, emoji categories, equation gallery.
- `document.insert.symbols` — `{query?, font?, subset?}` → matches.
- `document.insert.equation` — `{equation}` → normalised equation,
  Unicode preview, Typst math.
- `document.insert.inkEquation` — `{strokes}` → ranked candidates.

## UI

Transient `DocumentSymbolsBar` (insert-bar pattern) opened from
Insert > Symbol / Special character / Equation / Emoji, with tabs:
Symbols (font + subset pickers, search, recently used, glyph grid,
character code readout, AutoCorrect assignment field), Special
characters (list with shortcuts), Equation (gallery, linear-source
editor with live preview, display toggle, ink canvas with candidate
insert), Emoji (category grid + search). Alt+= opens the Equation
tab (Word's new-equation shortcut). EN/CS/SK strings, i18n parity
gated. Recently used persists in localStorage; AutoCorrect
assignments persist through the existing options store.

## Partials (annotated in parity)

- Symbol-font glyphs insert the Unicode character with the font
  family applied; private-use Wingdings codepoints are mapped to
  their Unicode equivalents rather than emitted raw.
- Ink recognition covers the template set above; free-form multi-
  symbol ink equations insert symbol-by-symbol from candidates.
- Equation editing is linear-source with preview (§16 structured
  editing is the follow-up).
