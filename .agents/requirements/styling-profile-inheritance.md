# Styling §W — profile inheritance + per-profile keybindings layer <!-- req:styling-profile-inheritance-0001 -->

Preserved contract detail (former plan: styling-profile-inheritance.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:styling-profile-inheritance-0002 -->

Contract for the last two §W boxes in `.agents/requirements/styling-engine.md`. General <!-- req:styling-profile-inheritance-0003 -->
customisation only: inheritance and keybindings are profile-folder data
over the shared stack machinery, never profile-identity branches.

## Profile inheritance <!-- req:styling-profile-inheritance-0004 -->

- `profile.json` manifest gains optional `extends: "<profileId>"`. <!-- req:styling-profile-inheritance-0005 -->
- `profileChain(state, id)` resolves root-first: the parent's chain, <!-- req:styling-profile-inheritance-0006 -->
  then the profile. Cycle-safe (visited set), missing parent stops the
  chain, depth capped at 8. A profile extending itself resolves to
  itself alone.
- `expandedProfileStack(state, id)` is the activation stack: every <!-- req:styling-profile-inheritance-0007 -->
  chain profile's manifest layers in order, root first, so the child
  overrides the parent per key exactly like stack order already does.
  A layer ref is included when its document is present, or when the
  profile is a lazy built-in whose documents have not loaded yet
  (`ensureStackProfiles` loads by stack profile id and re-resolves).
- `profileActivationPatch` activates the expanded stack. Callers that <!-- req:styling-profile-inheritance-0008 -->
  pre-load built-ins load the whole chain first.
- The stack editor shows `extends <label>` on the profile card and an <!-- req:styling-profile-inheritance-0009 -->
  Extends picker for user profiles (none + every profile except itself
  and its descendants, so the UI cannot create a cycle; imported cycles
  still resolve safely). Changing the parent of the active profile
  re-applies the expanded stack as a stack edit within its bucket.
- "Modified" detection and the layer-diff view use the expanded stack, <!-- req:styling-profile-inheritance-0010 -->
  so inherited layers are visible and attributed to their own profile.
- Export/import round-trips `extends` (manifest JSON) and the server <!-- req:styling-profile-inheritance-0011 -->
  folder mirror accepts it (zod, same id shape).

## Per-profile keybindings layer <!-- req:styling-profile-inheritance-0012 -->

- New layer kind `keybindings` (`keybindings.json` in the folder), <!-- req:styling-profile-inheritance-0013 -->
  joining layout/color/ui-icons/file-icons/context-menu everywhere the
  kind list drives behaviour: stack editor add-layer row, folder
  import/export, server mirror, save-current-as-profile.
- The layer document sets one key, `keybindings.overrides` <!-- req:styling-profile-inheritance-0014 -->
  (`{commandId: binding}`, `''` = unbound), which becomes
  theme-managed: layers may set it, resolution merges it per command
  (later layer wins per command, like icon mappings), and the user
  layer diffs per command against the stack base — a rebind survives
  stack edits without pinning the profile's other bindings, and
  deleting a profile-bound command from the live record diffs as an
  explicit unbind.
- Parsing sanitises the layer value: string bindings only, bounded <!-- req:styling-profile-inheritance-0015 -->
  count/length, so an imported profile cannot smuggle arbitrary
  settings through the new kind (managed-key filter already applies).
- Keybindings editor reset semantics against a profile base: resetting <!-- req:styling-profile-inheritance-0016 -->
  a command the stack binds pins its default binding (diff wins over
  the layer); resetting everything pins defaults for every
  stack-bound command. Commands the stack does not bind reset by
  deletion as before.
- Save-current-as-profile captures the live keybinding overrides into <!-- req:styling-profile-inheritance-0017 -->
  the new profile's keybindings layer.
- Layer diff flattens `keybindings.overrides` per command. <!-- req:styling-profile-inheritance-0018 -->

## Verification <!-- req:styling-profile-inheritance-0019 -->

Unit tests (`.dev/tests/unit/profile-inheritance.test.ts`): chain order, <!-- req:styling-profile-inheritance-0020 -->
cycle/missing/depth guards, activation stack parent-first with child
winning per key, keybindings merge per command, user diff
(rebind + deletion-as-unbind), parse sanitisation, folder
export/import round-trip with `extends` + `keybindings.json`, diff
flattening. Theme-stack/settings-cleanup suites stay green; Biome
formatted; no headless screenshot under parallel load (check after
merge + hard-reload: duplicate VS Code, set Extends, apply; import a
profile with a keybindings layer and confirm the binding + reset).
