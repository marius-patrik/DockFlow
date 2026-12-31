# Document requirements — Equations (§16) <!-- req:document-equations-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-equations-0002 -->
parity state and open clauses live in [document.md](document.md)
(§16 Equations). No profile special cases.

This covers the equation engine, the Symbols bar equation tab, <!-- req:document-equations-0003 -->
`document.equations` procedures and their docs/tests. No new
dependencies, no profile special cases (layer data only).

Base it builds on (§3 Symbols): inline atom node `equation` <!-- req:document-equations-0004 -->
(`source`, `display`), `EQUATION_GALLERY`, `equationPreview`,
`equationTypst`, ink recognition, Alt+= opens the equation tab,
Typst metadata round-trip.

## Engine — `packages/client/src/lib/document/equations.ts` (pure, server-usable) <!-- req:document-equations-0005 -->

- `EQUATION_STRUCTURES` — insertable templates by kind: fraction <!-- req:document-equations-0006 -->
  (stacked/skewed/linear/small), script (sub/superscript, both),
  radical (square/nth), integral (definite/indefinite/contour),
  large operator (sum/product/union/intersection), bracket
  (parenthesis/bracket/brace/angle/abs/floor/ceil), function
  (sin/cos/tan/log/ln/lim), accent (hat/bar/dot/tilde/vector),
  limit/log, operator (plus/minus/times/div/equals), matrix
  (2x2/3x3/cases/column vector). Each: `id`, `kind`, `label`,
  linear `template` with `□` placeholders.
- `MATH_SYMBOL_GALLERIES` — basic math, Greek (lower/upper), letters <!-- req:document-equations-0007 -->
  (script/fraktur/double-struck samples), operators, arrows,
  negated relations, scripts (super/sub), geometry; each entry
  `char`, `name`, `command` (linear source).
- `MATH_AUTOCORRECT` + `applyMathAutoCorrect(source, options)` — <!-- req:document-equations-0008 -->
  `\alpha`…`\infty`, `\frac` structure expansion, `->`, `<=`,
  `>=`, `!=`, `+-`, `...`; options `{enabled, replacements}` junk-
  repaired by `normalizeMathAutoCorrectOptions`; user replacements
  win over built-ins; disabled returns source unchanged.
- Format toggle: `equationLinear(source)` (canonical linear) and <!-- req:document-equations-0009 -->
  `equationProfessional(source)` (Unicode professional preview via
  `equationPreview`); `convertEquationFormat(source, format)`.
- `normalizeEquationOptions` — justification <!-- req:document-equations-0010 -->
  left/center/right/centered-group, line breaking
  (allow/before-operator/after-operator/never), operator spacing
  (tight/normal/wide); `applyOperatorSpacing(source, spacing)`.
- Numbering: `numberEquations(sources, options)` — position <!-- req:document-equations-0011 -->
  left/right/none, chapter-based `chapter.sequence` via SEQ
  semantics (`{chapter}` reset), returns label per equation;
  `equationNumberLabel(index, options)`.
- Gallery: `saveEquationToGallery(gallery, label, source)` / <!-- req:document-equations-0012 -->
  `removeEquationFromGallery` / `normalizeEquationGallery` —
  user gallery deduped by source, capped, junk-tolerant.
- Convert: `equationToNormalText(source)` (professional text) and <!-- req:document-equations-0013 -->
  `normalTextToEquation(text)` (recognises Unicode math back to
  linear commands, idempotent on linear input).
- Interchange: `equationToOmml(source)` (Word `m:oMath` with <!-- req:document-equations-0014 -->
  `m:f` fractions, `m:rad`, `m:sSup`/`m:sSub`, runs) and
  `ommlToEquation(xml)`; `equationToMathMl(source)` and
  `mathMlToEquation(xml)` — round-trip linear source for the
  supported structure set; XML escaped, no external entities.
- `latexToEquation(latex)` — strips `$…$`/`\[…\]`, maps <!-- req:document-equations-0015 -->
  `\dfrac`/`\tfrac`→`\frac`, `\left(`→`(`, `\cdot`, spacing
  commands dropped, `\text{…}` kept as text.
- Contexts: `EQUATION_CONTEXTS` body/table/text-box/header/footer/ <!-- req:document-equations-0016 -->
  footnote; `equationAllowedIn(context)` and
  `validateEquation(source, context)` (balanced braces, known
  commands reported, empty rejected, length cap).
- Notation presets: `NOTATION_PRESETS` chemical (`\ce{…}`-style <!-- req:document-equations-0017 -->
  linear, subscripts, arrows, charges) and physics (vectors,
  partial derivatives, bra-ket, units) built from structures +
  symbols; `expandChemicalNotation(source)`.

## Server — `document.equations` (auto-MCP) <!-- req:document-equations-0018 -->

`catalogue` (structures/galleries/presets/options defaults), <!-- req:document-equations-0019 -->
`convert` (format/LaTeX/OMML/MathML/normal-text conversions +
preview + Typst), `validate`, `number`, `autoCorrect` procedures.
Pure computation, bounded inputs.

## UI — Symbols bar equation tab <!-- req:document-equations-0020 -->

Structure palette (kind select + template buttons inserting into <!-- req:document-equations-0021 -->
the linear source), symbol gallery select + buttons, professional/
linear toggle, justification + numbering selects shown with the
preview, save-to-gallery (localStorage, user gallery buttons),
convert-to-text inserts plain text. EN/CS/SK strings.

## Verification <!-- req:document-equations-0022 -->

`.dev/tests/unit/document-equations.test.ts`, document smoke checks, <!-- req:document-equations-0023 -->
Biome, scoped build/typecheck as load allows.
