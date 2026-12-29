# Settings per profile

Patrik, 2026-12-27: "settings should be per profile". Switching profile
restores that profile's settings; tweaks made in one profile never leak
into another. General system, no profile special cases (hard rule): the
mechanism is keyed by profile id only and works for built-in, user, and
imported profiles alike.

## Contract

- Live values stay one flat record (`SettingsValues`); every consumer
  (`useSetting`, `applySettings`, Settings form) reads the active
  profile's values exactly as before.
- `ProfileState` (stored under `appearance.profileState` in the same
  record, so localStorage mirror + Postgres `user_settings` sync carry
  it atomically with the values) gains:
  `settingsByProfile: Record<bucketId, SettingsSnapshot>`.
- Bucket id = active profile id, or `__no_profile__` for the custom /
  cleared stack. Stack edits (reorder/enable/add/remove layers) are
  edits within the active profile and keep its bucket; clearing the
  stack switches to the `__no_profile__` bucket.
- A snapshot is a diff: theme-managed keys differing from the stack
  base (a tweak equal to the schema default still differs from the
  profile), other schema keys differing from `settings.json`
  defaults, plus every non-schema extra present in the live record
  (pinned panels, keybinding overrides, shell layout, icon mappings,
  custom icons, context menu, theme vars, future extras), excluding
  `appearance.profileState` itself and the pinned-panels migration
  marker. Diff form keeps the record small against the server's
  256 KB settings cap.
- Profile switch (`profileActivationPatch`, or `stackPatch` with a
  changed active id) is one atomic patch:
  1. capture the live values as the outgoing bucket's snapshot;
  2. reset schema keys to defaults and extras to their empty defaults
     (`general.pinnedPanels` to the default pinned list,
     `general.shellLayout` to `null`, mappings/overrides to `{}`,
     custom icons to `[]`);
  3. first visit to a bucket (no snapshot): inherit the current
     non-theme-managed values (language, autosave, keybindings, …) so
     account preferences carry in once, while theme-managed keys come
     from the profile alone — no tweak pollution;
  4. apply the resolved theme stack;
  5. apply the target bucket's snapshot on top when one exists.
  `base` in the new profile state is the resolved stack, so
  `resolveThemedValues` keeps deriving user overrides as diff-vs-base.
- Reapplying the active profile and editing its stack preserve live
  tweaks (no bucket switch, no snapshot restore).
- Duplicate profile copies its settings bucket; save-current-as-profile
  seeds the new profile's bucket from the live values; deleting a user
  profile deletes its bucket. Importing over an existing id keeps that
  id's bucket (the user's settings for the profile).
- Migration from global: a legacy record with a profile state but no
  `settingsByProfile` seeds the active bucket from the current global
  values on first load (`mergeWithDefaults`, which every load path —
  localStorage, server merge, apply — passes through). The next save
  persists the migrated record to localStorage and Postgres. Records
  with no profile state seed on the first profile switch instead
  (capture step above).
- Settings UI indicates scope: the Settings panel header area names the
  active profile ("Settings for VS Code profile — switching profiles
  restores each profile's own settings"), and the Profiles editor says
  the same where profiles are applied. Profile cards show `modified`
  when the live stack diverges from the profile's manifest stack.

## Verification

- Unit tests (`.dev/tests/unit/theme-stack.test.ts`): switch away and back
  restores tweaks per profile (managed + non-managed + extras), first
  visit inherits non-managed only, legacy migration seeds the active
  bucket, clear-stack round-trips through `__no_profile__`, snapshot
  diff form, parse drops malformed buckets.
- `.dev/scripts/theme-stack-smoke.ts` covers the same round-trip end to end.
- Existing test "user tweak survives a profile switch" changes meaning:
  the tweak now survives by being restored when switching back, and the
  other profile shows its own value in between.
