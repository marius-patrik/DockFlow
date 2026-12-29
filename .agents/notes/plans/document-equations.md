# Document — Equations (§16)

Contract for the §16 Equations slice of `.agents/notes/requirements/document.md`.
Disjoint from merge-pending §5 Design, §7 References, §8 Mailings,
§12 Sections, §13 Style Sets, §14 Tables and §15 Lists stacks: this
slice touches only the equation engine, the Symbols bar equation tab,
`document.equations` procedures and their docs/tests. No new
dependencies, no profile special cases (layer data only).

Existing base (§3 Symbols): inline atom node `equation`
(`source`, `display`), `EQUATION_GALLERY`, `equationPreview`,
`equationTypst`, ink recognition, Alt+= opens the equation tab,
Typst metadata round-trip.

## Engine — `packages/client/src/lib/document/equations.ts` (pure, server-usable)

- `EQUATION_STRUCTURES` — insertable templates by kind: fraction
  (stacked/skewed/linear/small), script (sub/superscript, both),
  radical (square/nth), integral (definite/indefinite/contour),
  large operator (sum/product/union/intersection), bracket
  (parenthesis/bracket/brace/angle/abs/floor/ceil), function
  (sin/cos/tan/log/ln/lim), accent (hat/bar/dot/tilde/vector),
  limit/log, operator (plus/minus/times/div/equals), matrix
  (2x2/3x3/cases/column vector). Each: `id`, `kind`, `label`,
  linear `template` with `□` placeholders.
- `MATH_SYMBOL_GALLERIES` — basic math, Greek (lower/upper), letters
  (script/fraktur/double-struck samples), operators, arrows,
  negated relations, scripts (super/sub), geometry; each entry
  `char`, `name`, `command` (linear source).
- `MATH_AUTOCORRECT` + `applyMathAutoCorrect(source, options)` —
  `\alpha`…`\infty`, `\frac` structure expansion, `->`, `<=`,
  `>=`, `!=`, `+-`, `...`; options `{enabled, replacements}` junk-
  repaired by `normalizeMathAutoCorrectOptions`; user replacements
  win over built-ins; disabled returns source unchanged.
- Format toggle: `equationLinear(source)` (canonical linear) and
  `equationProfessional(source)` (Unicode professional preview via
  `equationPreview`); `convertEquationFormat(source, format)`.
- `normalizeEquationOptions` — justification
  left/center/right/centered-group, line breaking
  (allow/before-operator/after-operator/never), operator spacing
  (tight/normal/wide); `applyOperatorSpacing(source, spacing)`.
- Numbering: `numberEquations(sources, options)` — position
  left/right/none, chapter-based `chapter.sequence` via SEQ
  semantics (`{chapter}` reset), returns label per equation;
  `equationNumberLabel(index, options)`.
- Gallery: `saveEquationToGallery(gallery, label, source)` /
  `removeEquationFromGallery` / `normalizeEquationGallery` —
  user gallery deduped by source, capped, junk-tolerant.
- Convert: `equationToNormalText(source)` (professional text) and
  `normalTextToEquation(text)` (recognises Unicode math back to
  linear commands, idempotent on linear input).
- Interchange: `equationToOmml(source)` (Word `m:oMath` with
  `m:f` fractions, `m:rad`, `m:sSup`/`m:sSub`, runs) and
  `ommlToEquation(xml)`; `equationToMathMl(source)` and
  `mathMlToEquation(xml)` — round-trip linear source for the
  supported structure set; XML escaped, no external entities.
- `latexToEquation(latex)` — strips `$…$`/`\[…\]`, maps
  `\dfrac`/`\tfrac`→`\frac`, `\left(`→`(`, `\cdot`, spacing
  commands dropped, `\text{…}` kept as text.
- Contexts: `EQUATION_CONTEXTS` body/table/text-box/header/footer/
  footnote; `equationAllowedIn(context)` and
  `validateEquation(source, context)` (balanced braces, known
  commands reported, empty rejected, length cap).
- Notation presets: `NOTATION_PRESETS` chemical (`\ce{…}`-style
  linear, subscripts, arrows, charges) and physics (vectors,
  partial derivatives, bra-ket, units) built from structures +
  symbols; `expandChemicalNotation(source)`.

## Server — `document.equations` (auto-MCP)

`catalogue` (structures/galleries/presets/options defaults),
`convert` (format/LaTeX/OMML/MathML/normal-text conversions +
preview + Typst), `validate`, `number`, `autoCorrect` procedures.
Pure computation, bounded inputs.

## UI — Symbols bar equation tab

Structure palette (kind select + template buttons inserting into
the linear source), symbol gallery select + buttons, professional/
linear toggle, justification + numbering selects shown with the
preview, save-to-gallery (localStorage, user gallery buttons),
convert-to-text inserts plain text. EN/CS/SK strings.

## Verification

`.dev/tests/unit/document-equations.test.ts`, document smoke checks,
Biome, scoped build/typecheck as load allows.
