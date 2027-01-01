# `.data/` folder and resource packs <!-- req:data-folder-0001 -->

Preserved contract detail (former plan: data-folder.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:data-folder-0002 -->

Decision: add a `.data` folder and move profiles under it <!-- req:data-folder-0003 -->
with an empty `resourcepacks` subfolder; then profiles are renamed to
resource packs — subfolders languages/layouts/profiles/icons
(file + ui)/themes, files named per pack, multiple options each.

## Layout <!-- req:data-folder-0004 -->

- `.data/resourcepacks/<pack>/` — one built-in resource pack per <!-- req:data-folder-0005 -->
  profile (dockflow, vscode, claude, chatgpt, macos, windows,
  windows-xp, zed), tracked in git:
  - `languages/` — the pack's translations (Decision: <!-- req:data-folder-0006 -->
    translations belong in resource packs; empty today, `.gitkeep`;
    EN/CS/SK stay in `packages/client/src/i18n/` until the language-pack migration,
    `.agents/requirements/language-pack-format.md` §7, moves them here).
  - `profiles/profile.yaml` — profile manifest <!-- req:data-folder-0007 -->
    `{id,label,description,stack}`; the layers sit beside it as
    `profiles/layout.yaml`, `profiles/color.yaml`,
    `profiles/ui-icons.yaml`, `profiles/file-icons.yaml`,
    `profiles/context-menu.yaml`, `profiles/keybindings.yaml`,
    `profiles/video.yaml`. One canonical YAML document per layer;
    no JSON copies (#1730).
- `.data/user-profiles/<userId>/<id>/` — server mirror of an account's <!-- req:data-folder-0008 -->
  user profiles (`packages/server/src/profiles.ts`), gitignored runtime data.
  Kept apart from the shipped packs so a user id can never collide
  with or overwrite a built-in pack; the settings record (Postgres,
  per account) stays the sync source of truth.

## Contract <!-- req:data-folder-0009 -->

- Layer kinds, manifest shape, resolution order, lazy loading of <!-- req:data-folder-0010 -->
  non-default packs and settings semantics are unchanged; only the
  on-disk layout and names move.
- Every code, script, test and current-doc reference points at the new <!-- req:data-folder-0011 -->
  paths; historical changelog entries keep the path that was true then.
