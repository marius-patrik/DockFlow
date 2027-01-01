# Styling DRY audit E — typography / spacing / iconography + enforcement <!-- req:styling-ratchet-gate-0001 -->

Preserved contract detail (former plan: styling-ratchet-gate.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:styling-ratchet-gate-0002 -->

Audit at dev `ebd8889e` (2026-12-28). Scope: `packages/client/src/**.{ts,tsx,css}` <!-- req:styling-ratchet-gate-0003 -->
minus vendored `hairline/` + `react-bits/` and i18n copy
(2,061 files, 458 tsx). Gate: `.dev/scripts/styling-ratchet.ts`, wired
into `.dev/scripts/verify.ts` next to the quality ratchets; baseline
`.dev/scripts/styling-ratchet-baseline.json` only shrinks
(`--write-baseline` refuses to raise any count).

## What is already DRY <!-- req:styling-ratchet-gate-0004 -->

- Type scale in `@theme` (`packages/client/src/index.css`): `--text-xs..display` <!-- req:styling-ratchet-gate-0005 -->
  (12/13/14/16/20/24/28/32/40px at 14px root) with paired
  line-heights; `--font-weight-normal/medium/semibold/bold`;
  `--tracking-*` incl. header/label/body; `--leading-ui/prose/
  code/list`. Utilities resolving through these are tokenised.
- Icon scale: `--icon-size` base with xs/sm/lg/xl steps derived by <!-- req:styling-ratchet-gate-0006 -->
  `calc()`, plus CSS remapping `svg.lucide.size-*` onto it.
- Spacing: `--shell-spacing` (= `max(var(--main-gap), 4px)`) with <!-- req:styling-ratchet-gate-0007 -->
  `--space-xs..2xl` multiples; 95 `var(--shell-spacing)` uses.

## Distributions (occurrences) <!-- req:styling-ratchet-gate-0008 -->

Typography classes: `text-xs` 3024, `text-sm` 1181, `text-base` 52, <!-- req:styling-ratchet-gate-0009 -->
`text-lg` 17, `text-xl`/`2xl` 6+6, `3xl` 4, `4xl` 3, `display` 3.
Weights: medium 813, semibold 144, normal 21, bold 1 (all
tokenised). Tracking: wide 37, tight/widest 6+6, wider 4, rest ≤2,
one `tracking-[0.2em]`.

The bypass: `text-[Npx]` 331 (11px×216, 10px×72, 13px×26, 9px×13, <!-- req:styling-ratchet-gate-0010 -->
7.5/8/6.5/6px×1 each) + `text-[0.85em]`×3. These break the stated
12px minimum UI text, ignore `appearance.fontSize` scaling, and
concentrate in `packages/client/src/components/**` (316; panels 15, ui primitives
0 — worst: cad/CustomisationSection 19, cad/AccessibilitySection
15, document/DocumentSidebar 14). Leading: only 8 uses of the
token steps (ui/prose/code/list ×2 each) vs 35
non-token (`relaxed` 11, `snug` 7, `tight`/`none` 4+4, numeric
3.5/5/3/4, `leading-[1.5]`×1).

Spacing utilities (p/m/gap/space, 7,775 total): 1×2845, 2×2467, <!-- req:styling-ratchet-gate-0011 -->
1.5×807, 3×665, 0.5×444, 4×142, auto×132, 0×68, 6×58, 2.5×47,
5×28, 7×23, 8×18, 10×16, px×9, 3.5×2, 20×2, 9/14×1 — 18 distinct
steps. Arbitrary spacing is rare (18, of which 10 are tokenised
`var/calc(--shell-spacing)`; 8 literal: `-0.3rem`/`-0.15rem`/`3px`
×2, `2px`/`18%` ×1). Structural issue: the 7,775 utilities resolve
through Tailwind `--spacing: 0.25rem`, **not** `--shell-spacing`,
so changing the shell gap does not respace panels — two spacing
systems that coincide only at the 4px default. One-token fix
(separate change, visual pass required): `--spacing:
var(--shell-spacing)`.

Iconography: `size-*` classes 1,272 — 3.5×421, 4×398, 3×143 <!-- req:styling-ratchet-gate-0012 -->
(de-facto three icon sizes 14/16/12px), then 7×69, 6×66, 5×36,
8×35, 2×22, 10×20, full×16, 9×10, 2.5×7, 1.5×6, 12/14/28/40×3-4,
16×3, 20/44×2, 1/24×1 (21 distinct steps; ≥6 is mostly boxes/
avatars, not glyphs). Numeric `size={N}` props 90 with 10 distinct
values: 14×25, 16×23, 15×21, 13×12, 40×3, 20×2, 12/28/32/1×1 —
13/15px are off-scale inventions between the 12/14/16 steps.
`size-[Npx]`×6, `strokeWidth={N}`×42 (1.75/1.5×7, 1/0.25×4, …).
Only 30 `var(--icon-size*)` consumptions vs 1,272 `size-*` — the
CSS remap layer is what actually tokenises icons today.

Arbitrary Tailwind values `[]`: 940 total; by prefix text 340, <!-- req:styling-ratchet-gate-0013 -->
data-* variants ~312 (state selectors, not styling literals),
grid-cols 42, max-h 37, rounded 30, h/w/size 17/11/13, bg 11,
z 10. By value kind: px 368, var/calc 92, % 35, rem 17, em 4,
other 424 (mostly data-state strings). CSS declarations:
`font-size:` literal 32 (0.75rem×8, 0.875rem×5, …) vs var() ~20;
`font-weight:` literal 21 vs var() 8; `line-height:` literal 24.
Inline `fontSize: N` 19 (mostly document/canvas content).

## Enforcement design <!-- req:styling-ratchet-gate-0014 -->

Two metric families, both ratcheted (increase = verify failure, <!-- req:styling-ratchet-gate-0015 -->
decrease = warn to shrink baseline, baseline never raises):

1. **Count metrics** — occurrences of a hardcoded form: <!-- req:styling-ratchet-gate-0016 -->
   `textArbitraryPx` 331, `textArbitraryRelative` 3,
   `fontWeightArbitrary` 0, `leadingArbitrary` 1,
   `trackingArbitrary` 1, `leadingNonToken` 35,
   `spacingArbitraryLiteral` 8, `iconSizePropNumeric` 90,
   `iconSizeClassArbitraryPx` 6, `iconStrokeWidthNumeric` 42,
   `arbitraryPxOther` 24, `cssFontSizeLiteral` 32,
   `cssFontWeightLiteral` 21, `cssLineHeightLiteral` 24,
   `inlineFontSizeNumeric` 19.
2. **Distinct-value metrics** — steps in use; reusing a step is <!-- req:styling-ratchet-gate-0017 -->
   free, inventing one fails: `distinctTextArbitraryPx` 8,
   `distinctIconSizePropValues` 10, `distinctSizeClassValues` 21,
   `distinctSpacingScaleValues` 18,
   `distinctSpacingArbitraryValues` 5. These are what make
   "max three icon sizes / one spacing token" enforceable as the
   in-flight token work lands: each consolidation shrinks the
   baseline, and a new step cannot sneak back in.

Legal forms are never counted: token utilities, `var(--…)` / <!-- req:styling-ratchet-gate-0018 -->
`calc()` over tokens, `size-(--icon-size…)`. Comment lines exempt
(same convention as `.dev/scripts/ratchets.ts`, whose shell-only
`shellArbitraryPx` this complements repo-wide). Known limits:
regex-based (no AST), `size={expr}` and template-literal classes
escape counting, document-content font sizes are ratcheted rather
than banned.

## Migration queue (in payoff order) <!-- req:styling-ratchet-gate-0019 -->

1. `text-[11px]`/`text-[10px]` (288) → decide the sub-xs step: <!-- req:styling-ratchet-gate-0020 -->
   either a real `--text-2xs` token or fold into `text-xs`; then
   mechanical replace. `text-[13px]` (26) → `text-sm`,
   `text-[9px]` (13) → badge token.
2. Icon props 13/15px (33) → nearest of the three shared sizes; <!-- req:styling-ratchet-gate-0021 -->
   remaining `size={N}` → size classes / token vars.
3. `leading-relaxed/snug/tight` (22) → `--leading-*` steps. <!-- req:styling-ratchet-gate-0022 -->
4. `--spacing: var(--shell-spacing)` rebind + visual pass, then <!-- req:styling-ratchet-gate-0023 -->
   prune spacing steps 9/14/20/3.5 (6 uses) to shrink distincts.
5. CSS literal font-size/weight/line-height in `index.css` <!-- req:styling-ratchet-gate-0024 -->
   component rules → the per-surface `--*-font-size` registry
   vars that already exist for most surfaces.
