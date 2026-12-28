/**
 * Stacking themes + profiles.
 *
 * A profile is a FOLDER of YAML documents. Built-ins ship as resource
 * packs under .data/resourcepacks/<pack>/profiles/ (the zed pack still
 * ships as profiles/zed/*.json); user profiles use the same names:
 * A built-in profile is a RESOURCE PACK: YAML documents under
 * .data/resourcepacks/<pack>/profiles/ (the zed pack still ships as
 * profiles/zed/*.json). A user profile folder is YAML documents:
 *   profile.yaml    manifest {id,label,description,stack}
 *   layout.yaml     {kind:'layout',  label, settings:{…}}
 *   color.yaml      {kind:'color',   label, settings:{…}}
 *   ui-icons.yaml   {kind:'ui-icons',label, settings:{…}}
 *   file-icons.yaml {kind:'file-icons',label,settings:{…}}
 *   context-menu.yaml {kind:'context-menu',label,settings:{'general.contextMenu':{…}}}
 *   keybindings.yaml  {kind:'keybindings',label,settings:{'keybindings.overrides':{…}}}
 *   video.yaml      {kind:'video', label, settings:{'video.*':…}}
 * A built-in profile is a RESOURCE PACK: a folder of YAML documents
 * under .data/resourcepacks/<pack>/profiles/ (the zed pack still
 * ships as profiles/zed/*.json); a user profile folder is the same
 * YAML document shape:
 *   profile.yaml      manifest {id,label,description,stack}
 *   layout.yaml       {kind:'layout',  label, settings:{…}}
 *   color.yaml        {kind:'color',   label, settings:{…}}
 *   ui-icons.yaml     {kind:'ui-icons',label, settings:{…}}
 *   file-icons.yaml   {kind:'file-icons',label,settings:{…}}
 *   context-menu.yaml {kind:'context-menu',label,settings:{'general.contextMenu':{…}}}
 *   keybindings.yaml  {kind:'keybindings',label,settings:{'keybindings.overrides':{…}}}
 *   video.yaml        {kind:'video', label, settings:{'video.*':…}}
 * A built-in profile is a RESOURCE PACK: a folder of documents under
 * .data/resourcepacks/<pack>/ (manifest in profiles/, layers in
 * layouts/ themes/ icons/ profiles/; the zed pack still ships as
 * profiles/zed/*.json). The profile documents are YAML:
 *   profiles/profile.yaml    manifest {id,label,description,stack}
 *   profiles/layout.yaml     {kind:'layout',  label, settings:{…}}
 *   profiles/color.yaml      {kind:'color',   label, settings:{…}}
 *   profiles/ui-icons.yaml   {kind:'ui-icons',label, settings:{…}}
 *   profiles/file-icons.yaml {kind:'file-icons',label,settings:{…}}
 *   profiles/context-menu.yaml {kind:'context-menu',label,settings:{'general.contextMenu':{…}}}
 *   profiles/keybindings.yaml  {kind:'keybindings',label,settings:{'keybindings.overrides':{…}}}
 *   profiles/video.yaml      {kind:'video', label, settings:{'video.*':…}}
 * A user profile folder is the same YAML documents.
 * A manifest may `extends` another profile: activation stacks the
 * parent's layers first, then the child's (docs/plans/
 * styling-profile-inheritance.md).
 * Built-ins ship as folders in the repo (imported below); user profiles
 * are the same folder shape stored in the settings record (localStorage +
 * Postgres per account) and mirrored to data/profiles/<userId>/<id>/ on
 * the server (src/server/profiles.ts). Import/export is folder or zip.
 *
 * Resolution: schema defaults -> theme stack layers (ordered, later
 * overrides earlier, per-key; appearance.themeVars merges per mode per
 * variable) -> user overrides. User tweaks are the diff between the
 * stored values and the last resolved stack snapshot (`base` in the
 * profile state), so built-ins are never mutated.
 *
 * Settings are per profile (docs/plans/settings-per-profile.md): the
 * profile state carries a settings snapshot per profile bucket, a
 * switch captures the outgoing profile's live values and restores the
 * incoming profile's, and tweaks never leak across profiles.
 * See docs/adr/0024-stacking-themes-profiles.md.
 */

/** Split into declaration parts under ./theme-stack/ so no single file is a god-file. */
export {
  THEME_LAYER_KINDS,
  NO_PROFILE_BUCKET,
  EMPTY_PROFILE_STATE,
  BUILTIN_PROFILES,
  builtinProfileLoaded,
  ensureBuiltinProfile,
  ensureStackProfiles,
} from './theme-stack/part-01';
export type {
  ThemeLayerKind,
  ThemeLayerDoc,
  ProfileManifest,
  ProfileFolder,
  StackLayerRef,
  ProfileSettingsSnapshot,
  ProfileState,
} from './theme-stack/part-01';
export {
  THEME_MANAGED_KEYS,
  SCHEMA_DEFAULTS,
  parseKeybindingOverrides,
  parseKeybindingWhenClauses,
  parseProfileFolder,
  parseProfileState,
  allProfiles,
  findProfile,
  profileChain,
  expandedProfileStack,
  resolveStack,
  userOverrides,
  settingsBucketId,
} from './theme-stack/part-02';
export {
  PROFILE_EXTRA_DEFAULTS,
  snapshotProfileSettings,
  migrateLegacyProfileSettings,
  resolveThemedValues,
  profileActivationPatch,
  stackPatch,
  profileFolderFiles,
  profileFromFiles,
  importedThemeProfile,
  vscodeThemeProfile,
} from './theme-stack/part-03';
