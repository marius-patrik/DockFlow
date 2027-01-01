# Canonical screenshots

Exactly one screenshot per surface, named `<surface-id>.png` after
the surface registry in `.dev/scripts/pr-screenshots.ts`
(`SCREENSHOT_SURFACES`).

The screenshots workflow replaces a surface's file in place on the
PR branch / `dev` whenever that surface is captured; the old
capture is overwritten, never archived. There is no separate
screenshots branch and no per-PR or per-landing folder.

`.dev/scripts/screenshots-gate.ts` (run by verify, static shard)
fails on a missing, extra, duplicated, nested, or non-canonical
entry. A surface with no canonical screenshot yet is always
planned by the next screenshots run, so the set completes itself.
