/**
 * Stacking themes + profiles.
 *
 * A profile is a FOLDER of YAML documents. Built-ins ship as resource
 * packs under .data/resourcepacks/<pack>/profiles/ (one canonical
 * YAML document per layer, no JSON copies — #1730); a user profile
 * folder is the same YAML document shape:
 *   profile.yaml    manifest {id,label,description,stack}
 *   layout.yaml     {kind:'layout',  label, settings:{…}}
 *   color.yaml      {kind:'color',   label, settings:{…}}
 *   ui-icons.yaml   {kind:'ui-icons',label, settings:{…}}
 *   file-icons.yaml {kind:'file-icons',label,settings:{…}}
 *   context-menu.yaml {kind:'context-menu',label,settings:{'general.contextMenu':{…}}}
 *   keybindings.yaml  {kind:'keybindings',label,settings:{'keybindings.overrides':{…}}}
 *   video.yaml      {kind:'video', label, settings:{'video.*':…}}
 * A manifest may `extends` another profile: activation stacks the
 * parent's layers first, then the child's (.agents/requirements/
 * styling-profile-inheritance.md).
 * Built-ins ship as folders in the repo (imported below); user profiles
 * are the same folder shape stored in the settings record (localStorage +
 * Postgres per account) and mirrored to data/profiles/<userId>/<id>/ on
 * the server (packages/server/src/profiles.ts). Import/export is folder or zip.
 *
 * Resolution: schema defaults -> theme stack layers (ordered, later
 * overrides earlier, per-key; appearance.themeVars merges per mode per
 * variable) -> user overrides. User tweaks are the diff between the
 * stored values and the last resolved stack snapshot (`base` in the
 * profile state), so built-ins are never mutated.
 *
 * Settings are per profile (.agents/requirements/settings-per-profile.md): the
 * profile state carries a settings snapshot per profile bucket, a
 * switch captures the outgoing profile's live values and restores the
 * incoming profile's, and tweaks never leak across profiles.
 * See .agents/decisions/0024-stacking-themes-profiles.md.
 */

export type {
  ProfileFolder,
  ProfileState,
  ThemeLayerKind,
} from './theme-stack/part-01';
/** Split into declaration parts under ./theme-stack/ so no single file is a god-file. */
export {
  BUILTIN_PROFILES,
  EMPTY_PROFILE_STATE,
  ensureAllBuiltinProfiles,
  ensureBuiltinProfile,
  ensureStackProfiles,
  NO_PROFILE_BUCKET,
  THEME_LAYER_KINDS,
} from './theme-stack/part-01';
export {
  allProfiles,
  expandedProfileStack,
  findProfile,
  parseKeybindingOverrides,
  parseKeybindingWhenClauses,
  parseProfileFolder,
  parseProfileState,
  profileChain,
  profileStackApplied,
  resolveStack,
  SCHEMA_DEFAULTS,
  THEME_MANAGED_KEYS,
  userOverrides,
} from './theme-stack/part-02';
export {
  migrateLegacyProfileSettings,
  PROFILE_EXTRA_DEFAULTS,
  profileActivationPatch,
  profileFolderFiles,
  profileFromFiles,
  repairPoisonedSnapshot,
  resolveThemedValues,
  snapshotProfileSettings,
  stackPatch,
  vscodeThemeProfile,
} from './theme-stack/part-03';
