# ADR-0035: CI Verify environment parity and icon resolution

- Status: Accepted 2026-12-28
- Date: 2026-12-28

## Context

After the typecheck/dead-code and Verify-gate branches merged to
`dev` (PR #377), Verify still failed five sections: docs freshness,
quality ratchets (`biomeIgnore` 88 > 87, `filesOver800Lines` 6 > 5),
blender smoke (diacritic text mesh non-manifold), headless e2e
(Explorer panel never opened, 600s timeout) and latency (palette
input never appeared). The CI server-log artifact showed the e2e and
latency failures shared one root cause: `PanelIcon(problems)`
rendered an undefined component — the `problems` default icon
`circle-alert` existed in the static pack but not the animated pack,
crashing the shell render. The blender failure was environmental:
the server type engine defaults to Noto Sans, CI had no Noto font
installed, and the DejaVu fallback's diacritic contours extrude to a
non-manifold mesh (52 non-manifold edges vs 0 for Noto).

## Decision

- Every default panel icon name resolves in both the animated and
  static packs, and icon resolution falls back through the other
  pack to a plain glyph instead of ever rendering undefined.
  `.dev/tests/unit/panel-icons.test.ts` gates the invariant.
- CI provisions the fonts the server type engine defaults to
  (`fonts-noto-core` in the Verify job), the same way it provisions
  Postgres, Chrome, pandoc and typst. Environment parity is a
  provisioning fix, not a test change.
- Ratchet regressions are fixed at the source (focus via ref
  callback instead of `autoFocus` + ignore; merge-artefact blank
  import lines removed), and baselines shrink to the new counts.
  Baselines never rise to meet a regression (ADR-0034).

## Consequences

Verify's remaining sections (docs freshness via this ADR, ratchets,
blender smoke, e2e, latency) pass on the same code that ships;
a missing icon name or missing font can no longer silently take
down the shell or the smoke gate.

## Amendment (2026-12-29)

Superseded in part (2026-12-29): no ratchets/baselines/budgets and no docs-freshness gate; defect counts are zero in CI. Icon-resolution and CI environment-parity decisions remain governing. CI is green on current `dev`.
