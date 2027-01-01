# UX phase 33 — smart defaults from context <!-- req:ux-phase33-0001 -->

Preserved contract detail (former plan: ux-phase33.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase33-0002 -->

Contract for the §18 Forms P1 remainder in `.agents/requirements/ux.md` <!-- req:ux-phase33-0003 -->
("smart defaults from context (branch name, file name, table name)"),
after phase 32 covered format-on-blur + unit-aware numeric inputs.

## Problem <!-- req:ux-phase33-0004 -->

Create dialogs open with an empty name field even when the surrounding <!-- req:ux-phase33-0005 -->
context already knows a sensible starting point: the folder a file is
created in (its sibling files share an extension), the commit message
and changed paths behind a new branch, and the tables already in a
schema. The user types a throwaway name from scratch, and a collision
with an existing name is only discovered on submit.

## Contract <!-- req:ux-phase33-0006 -->

- **Pure engine** `packages/client/src/lib/smart-defaults/` (one function per file, <!-- req:ux-phase33-0007 -->
  unit-tested, junk-tolerant):
  - `slugifyName(text, separator)` — diacritics-folded lowercase slug <!-- req:ux-phase33-0008 -->
    (`-` or `_`), empty for junk.
  - `uniqueName(base, taken, separator?)` — `base`, else `base-2`, <!-- req:ux-phase33-0009 -->
    `base-3`, …; comparison is case-insensitive; an existing
    `base-2` is skipped, never reused.
  - `suggestFileName({ siblings, activeFileName? })` — `untitled` <!-- req:ux-phase33-0010 -->
    plus the majority sibling-file extension (dotfiles and
    extensionless files do not vote; ties break alphabetically for
    determinism), falling back to the active file's extension, then
    no extension; uniquified against sibling names. Folder sibling
    is `suggestFolderName(siblings)` → `new-folder`, uniquified.
  - `suggestBranchName({ commitMessage?, changedPaths?, <!-- req:ux-phase33-0011 -->
    existingBranches })` — a conventional-commit prefix in the
    message becomes the branch prefix (`fix: login` → `fix/login`);
    a plain message slugs under the prefix style the repo already
    uses (majority `feat/`-style prefix among existing branches,
    else `feat/`); with no message, the shared top directory of the
    changed paths names it (`packages/client/src/…` → `feat/src-changes`); otherwise
    `new-branch`. Always uniquified against existing branches and
    git-ref safe (no `..`, no trailing `.lock`, capped length).
  - `suggestTableName(existingTables)` — `new_table`, uniquified <!-- req:ux-phase33-0012 -->
    with `_2`, `_3`, … (snake_case, matching the placeholder style).
- **Wiring** (suggestion is a prefill, never a commitment — the text <!-- req:ux-phase33-0013 -->
  is selected on focus so typing replaces it):
  - Explorer New file / New folder: siblings are fetched for the <!-- req:ux-phase33-0014 -->
    target folder (root uses the loaded listing), the active file
    contributes its extension; a late fetch only replaces the
    generic prefill, never text the user already typed.
  - Source Control New branch: prefilled from the current commit <!-- req:ux-phase33-0015 -->
    message, changed paths and existing branch names.
  - Database Create table: prefilled uniquified against the <!-- req:ux-phase33-0016 -->
    schema's existing tables; reopening starts from a fresh
    suggestion instead of the last created name.
- One i18n hint key EN/CS/SK (`smartDefaultHint`) under each field: <!-- req:ux-phase33-0017 -->
  the name is a suggestion from context, type to replace it.
- No new dependencies or settings; no profile special cases. <!-- req:ux-phase33-0018 -->

## Verification <!-- req:ux-phase33-0019 -->

Unit tests (`.dev/tests/unit/smart-defaults.test.ts`): slug folding, <!-- req:ux-phase33-0020 -->
uniquify numbering/case/skips, majority extension + tie-break +
active-file fallback + collision, folder naming, branch prefix
styles (conventional, repo style, changed-path, fallback) +
uniquify + ref safety, table naming.
