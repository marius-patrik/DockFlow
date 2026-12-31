# `.data/` folder and resource packs

Decision: add a `.data` folder and move profiles under it
with an empty `resourcepacks` subfolder; then profiles are renamed to
resource packs — subfolders languages/layouts/profiles/icons
(file + ui)/themes, files named per pack, multiple options each.

## Layout

- `.data/resourcepacks/<pack>/` — one built-in resource pack per
  profile (dockflow, vscode, claude, chatgpt, macos, windows,
  windows-xp, zed), tracked in git:
  - `languages/` — the pack's translations (Decision:
    translations belong in resource packs; empty today, `.gitkeep`;
    EN/CS/SK stay in `packages/client/src/i18n/` until the language-pack migration,
    `.agents/plans/language-pack-format.md` §7, moves them here).
  - `profiles/profile.yaml` — profile manifest
    `{id,label,description,stack}`; the layers sit beside it as
    `profiles/layout.yaml`, `profiles/color.yaml`,
    `profiles/ui-icons.yaml`, `profiles/file-icons.yaml`,
    `profiles/context-menu.yaml`, `profiles/keybindings.yaml`,
    `profiles/video.yaml`. One canonical YAML document per layer;
    no JSON copies (#1730).
- `.data/user-profiles/<userId>/<id>/` — server mirror of an account's
  user profiles (`packages/server/src/profiles.ts`), gitignored runtime data.
  Kept apart from the shipped packs so a user id can never collide
  with or overwrite a built-in pack; the settings record (Postgres,
  per account) stays the sync source of truth.

## Contract

- Layer kinds, manifest shape, resolution order, lazy loading of
  non-default packs and settings semantics are unchanged; only the
  on-disk layout and names move.
- Every code, script, test and current-doc reference points at the new
  paths; historical changelog entries keep the path that was true then.
