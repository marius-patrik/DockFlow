# ADR-0034: Text-safe foreground vars and shared type/icon scales

- Status: Accepted 2026-12-28
- Date: 2026-12-28

## Context

CI Verify failed on gates that had drifted from the code: theme
registry defaults no longer matched the live CSS, WCAG audit found
100 new contrast failures (editor/git/error/status foregrounds aliased
accent colours such as `--destructive`/`--warning`, which are surface
colours, not text-on-background colours), the styling ratchet counted
numeric icon-size props and document-content font-size literals, and
merge artefacts had fused a second copy of the TODO table (428 rows)
into `.agents/PLAN.md`.

## Decision

- Foreground vars that render as text on the app background derive
  from their accent by mixing toward `--foreground`
  (`color-mix(in oklch, var(--destructive) 60%, var(--foreground))`,
  50% for warning/success/info), so every profile inherits a
  contrast-safe text colour from its own palette. The contrast audit
  resolves two-colour `color-mix` the same way the theme-editor
  contrast engine does; pairs it previously could not parse are now
  audited, not skipped.
- Theme registry defaults are the live CSS defaults. When they
  disagree, the CSS is what renders, so the registry moves.
- Icon sizing is class/token based: `size-3.5`/`size-4`/`size-5`
  bucket into `--icon-size-sm`/`--icon-size`/`--icon-size-lg`; the
  large bucket is one generic selector, not an enumeration of steps.
  Numeric `size={…}` props are legacy.
- Document-content type sizes come from shared per-domain scales
  (`SLIDE_FONT_SIZE` in `plugins/slide/functions/slide-font.ts`,
  `SHEET_STYLE_FONT_SIZE` in `packages/client/src/lib/sheet-styles.ts`), never bare
  literals at call sites.
- Baselines only shrink. A gate that cannot see a value (unparseable
  colour, split whats-new part files, fixture strings) is fixed to
  see it, never allowlisted around.

## Consequences

Verify-only gates (docs freshness/drift, theme drift, WCAG, secret
scan, flaky quarantine, merge artefacts, styling ratchet, frozen
acceptance hash) pass on `agent/ci-green-verify`; baselines shrank
(theme drift 128→123, contrast 35→32 pinned, styling counts down
across nine metrics, secret-scan allowlist emptied). Frozen
acceptance re-pin and gate edits remain tier 3: human merge decision.

## Amendment (2026-12-29)

Superseded in part (2026-12-29): no ratchets, baselines or budgets — defect counts must be zero in CI, docs-freshness gate dropped, size limits warn only. The text-safe foreground, registry-default and shared scale decisions remain governing; 'baselines only shrink' and pinned counts above are historical.
