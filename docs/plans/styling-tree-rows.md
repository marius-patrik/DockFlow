# Styling: tree row height/indent/guide-line vars (§C/§M)

Contract for the STYLING-ENGINE §C box "List/tree row height + indent
vars per density" and §M box "Tree row height/indent/guide-line vars".

## Problem

Explorer tree rows hard-code their geometry in Tailwind classes
(`py-0.5 text-[13px]` compact sidebar, `py-1.5 text-sm` comfortable
panel, `gap-1.5 rounded-md px-2`) and the indent guides hard-code
`var(--border)` at 1px with an 8px offset, painted on file rows only.
Indent itself is already a theme-managed setting
(`workbench.treeIndent`, VS Code ships 8) with
`workbench.treeRenderIndentGuides` — that stays the indent contract;
what is missing is the row/guide geometry as theme vars, so a profile
cannot express e.g. VS Code's 22px square-cornered rows with its own
guide stroke as data.

## Vars (Shell group, registry + `index.css` defaults)

- `--tree-row-height: var(--density-row-height)` — per-density by
  construction (stock 2rem = today's comfortable row).
- `--tree-row-height-compact: calc(var(--density-row-height) * 0.75)`
  (stock 1.5rem, the global min-target floor).
- `--tree-row-font-size: 0.875rem`, `--tree-row-font-size-compact:
  0.8125rem` (today's text-sm / 13px).
- `--tree-row-radius: 0.375rem` (rounded-md), `--tree-row-gap:
  0.375rem` (gap-1.5), `--tree-row-padding-x: 0.5rem` (px-2 right
  side; left side is the indent computation).
- `--tree-guide-color: var(--border)`, `--tree-guide-width: 1px`,
  `--tree-guide-offset: 8px`.

Stock defaults reproduce today exactly.

## Consumption

File and folder rows carry `data-tree-row` (+ `data-compact` in the
sidebar density); one unlayered `[data-tree-row]` rule in `index.css`
owns height/font-size/radius/gap/right padding, replacing the
Tailwind geometry classes. Indent guides use one shared
`treeGuideStyle` helper for file AND folder rows (previously
file-only), reading guide colour/width/offset from the vars; the
gradient stop is `indent - width` so wider guides stay inside their
indent step. Guide visibility stays the
`workbench.treeRenderIndentGuides` setting.

## Profile data

VS Code ships 22px rows in both densities, 13px font, square corners
and its tree guide stroke (`#585858` dark / `#a9a9a9` light) in both
colour modes — data only, no profile branches.

## Verification

Unit tests pin registry group + stock defaults in CSS, the
data-tree-row consumption rule, guide var consumption in FileTree
(both row kinds), VS Code data in both modes, and no profile-identity
branch. Theme-stack suite green; theme-drift unchanged apart from
pre-existing FAILs.
