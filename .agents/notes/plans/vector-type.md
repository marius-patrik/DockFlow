# Vector Type System — plan + contract (slice 25, parity §10)

## Scope
Close the §10 partials that are pure document/layout logic: area type inside
a closed path, text wrap, type-area options (rows/columns/gutter/inset/first
baseline/auto-size/flow), threaded ports/show-threads state, fit headline,
optical margin, Touch Type per-character transforms, selection ranges
(char/word/line/paragraph/story), spellcheck + user dictionary, find-font /
missing-font substitution, hyphenation + justification options, paragraph
composer (DP optimum-fit) vs single-line (greedy), tabs with leaders, keep
options, story options, style redefine/next-style, underline/strikethrough
colour+offset, stylistic sets ss01–ss20 with names, variable-font named
instances, colour/emoji font status, CJK vertical metrics status, text
variables. Canvas caret/IME/bidi editing and live-text AI/PDF round-trip stay
open (noted in parity).

## Contract
- Engine: `packages/client/src/lib/illustrator/type-system.ts`, pure, shared client/server.
  Measure callbacks injected (server HarfBuzz / client estimate), so layout
  decisions are identical both sides.
- Model additions are optional fields on `TextNode`/`CharacterAttrs`/
  `ParagraphAttrs` (`typeArea`, `wrap`, `touchType`, `story`, `tabs`,
  `keep`, `hyphenation`, `justification`, `composer`, underline colour/offset,
  `fontStyle`); `normalizeDocument` passes them through, old documents load
  unchanged. No schema migration (document JSON).
- Server: `packages/server/src/illustrator-type.ts` procedures `typeLayout`
  (area-in-path/wrap/columns/composer line breaking), `typeOp`
  (touch-type, fit-headline, style redefine, variables, wrap make/release),
  `typeCheck` (spellcheck, missing fonts, font status). All auto-MCP via
  registry introspection, same permissions as other illustrator procedures.
- Panel: `TypePanel` gains Type area / Wrap / Story / Tabs / Keep /
  Hyphenation / Justification / Touch Type / Spellcheck sections; no profile
  special cases, shared controls only.
- i18n: panel strings follow existing TypePanel convention (hardcoded EN in
  this panel today); new keys only where the panel already localises.
- Verification: `.dev/tests/unit/illustrator-type-system.test.ts`, smoke checks in
  `.dev/scripts/illustrator-smoke.ts`, Biome + bun build on touched files.
