# `.data/` folder

Patrik 2026-12-28: add a `.data` folder, move profiles under it, and add
an empty `resourcepacks` subfolder.

## Layout

- `.data/profiles/<id>/` — built-in profile folders (manifest + JSON
  layers), imported by `src/lib/theme-stack.ts`; non-default profiles
  lazy-load exactly as before. Tracked in git.
- `.data/resourcepacks/` — empty (`.gitkeep` so git tracks it), reserved
  for resource packs.
- `.data/user-profiles/<userId>/<id>/` — server mirror of an account's
  user profiles (`src/server/profiles.ts`), gitignored runtime data.
  Kept apart from `.data/profiles/` so a user id can never collide with
  or overwrite a built-in profile folder; the settings record
  (Postgres, per account) stays the sync source of truth.

## Contract

- Profile folder shape, layer kinds, resolution order and settings
  semantics are unchanged; only paths move.
- Every code, script, test and current-doc reference points at the new
  paths; historical changelog entries keep the path that was true then.
