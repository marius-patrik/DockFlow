# Styling §Y — parity counter + grep gates

Contract (2026-12-27). Checklist: `.agents/notes/STYLING-ENGINE.md` §Y.
Skipped as already built on unmerged branches: chat (§U), spacing
(§C), dock/rail (§N), motion (§H), contrast (§K), density (§J),
sidebar/toast, token aliases (§A), panel-generic (§V), structured
editors + where-used (§A/§X).

## Behaviour

- `scripts/parity-count.ts` counts checked/open checkboxes in every
  `.agents/notes/parity/*.md` plus `.agents/notes/STYLING-ENGINE.md` (and
  `.agents/notes/UX-IMPROVEMENTS.md`, same checkbox convention), discovered by
  directory listing — a new parity file is counted with no code change.
  CLI prints one line per file plus a total; `--json` for tooling.
  `scripts/verify.ts` reports every file (previously sheet/slide/
  document only) plus the aggregate. Counts stay informational:
  parity volume is not a pass/fail gate.
- Grep gates live in `scripts/ratchets.ts` (shrink-only, wired into
  verify):
  - `profileIdentityBranches` broadened beyond `profile === 'x'`:
    `!==`/`==`/`!=`, reversed operands, and
    `profile*.includes('x')`/`indexOf` membership tests. Enum values
    that merely share a name with a profile (window-controls style
    `'macos'`/`'windows'`) are not profile identity and stay legal.
    Baseline 0 — any hit fails verify.
  - `shellHardcodedColours`: hex colours and numeric
    `rgb()/hsl()/oklch()` literals in shell components
    (`src/App.tsx`, top-level `src/components/*.tsx`,
    `src/components/ui/*.tsx`), excluding comment and `placeholder=`
    lines (example copy, not styling). Colour belongs in theme vars;
    the count may only shrink.
  - `shellArbitraryPx`: Tailwind arbitrary pixel values (`[13px]`)
    in the same shell scope. Geometry belongs in theme vars/density;
    the count may only shrink.
- New ratchet baselines are added at their measured values; no
  existing baseline is loosened.

## Verification

Unit tests for the counter (checkbox forms, discovery, totals) and
the gate patterns (profile-branch forms caught, window-controls enum
not caught, colour/px literals caught, placeholder/comment lines
exempt). Ratchets run green for the new keys at baseline; parity CLI
output matches `grep -c` counts per file.
