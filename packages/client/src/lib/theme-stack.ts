/**
 * Stacking themes + profiles.
 *
 * A profile is a FOLDER of YAML documents. Built-ins ship as resource
 * packs under .data/resourcepacks/<pack>/profiles/; user profiles use the same names:
 * A built-in profile is a RESOURCE PACK: YAML documents under
 * .data/resourcepacks/<pack>/profiles/. A user profile folder is YAML documents:
 *   profile.yaml    manifest {id,label,description,stack}
 *   layout.yaml     {kind:'layout',  label, settings:{…}}
 *   color.yaml      {kind:'color',   label, settings:{…}}
 *   ui-icons.yaml   {kind:'ui-icons',label, settings:{…}}
 *   file-icons.yaml {kind:'file-icons',label,settings:{…}}
 *   context-menu.yaml {kind:'context-menu',label,settings:{'general.contextMenu':{…}}}
 *   keybindings.yaml  {kind:'keybindings',label,settings:{'keybindings.overrides':{…}}}
 *   video.yaml      {kind:'video', label, settings:{'video.*':…}}
 * A built-in profile is a RESOURCE PACK: a folder of YAML documents
 * under .data/resourcepacks/<pack>/profiles/; a user profile folder is the same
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
 * layouts/ themes/ icons/ profiles/). The profile documents are YAML:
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
 * See .agents/notes/decisions/0024-stacking-themes-profiles.md.
 */

export { allProfiles } from './theme-stack/all-profiles';
export { ensureAllBuiltinProfiles } from './theme-stack/ensure-all-builtin-profiles';
export { ensureBuiltinProfile } from './theme-stack/ensure-builtin-profile';
export { ensureStackProfiles } from './theme-stack/ensure-stack-profiles';
export { expandedProfileStack } from './theme-stack/expanded-profile-stack';
export { findProfile } from './theme-stack/find-profile';
export { migrateLegacyProfileSettings } from './theme-stack/migrate-legacy-profile-settings';
export { parseKeybindingOverrides } from './theme-stack/parse-keybinding-overrides';
export { parseKeybindingWhenClauses } from './theme-stack/parse-keybinding-when-clauses';
export { parseProfileFolder } from './theme-stack/parse-profile-folder';
export { parseProfileState } from './theme-stack/parse-profile-state';
export type {
  ProfileFolder,
  ProfileState,
  ThemeLayerKind,
} from './theme-stack/part-01';
/** Split into declaration parts under ./theme-stack/ so no single file is a god-file. */
export {
  BUILTIN_PROFILES,
  EMPTY_PROFILE_STATE,
  NO_PROFILE_BUCKET,
  THEME_LAYER_KINDS,
} from './theme-stack/part-01';
export { SCHEMA_DEFAULTS, THEME_MANAGED_KEYS } from './theme-stack/part-02';
export { PROFILE_EXTRA_DEFAULTS } from './theme-stack/part-03';
export { profileActivationPatch } from './theme-stack/profile-activation-patch';
export { profileChain } from './theme-stack/profile-chain';
export { profileFolderFiles } from './theme-stack/profile-folder-files';
export { profileFromFiles } from './theme-stack/profile-from-files';
export { repairPoisonedSnapshot } from './theme-stack/repair-poisoned-snapshot';
export { resolveStack } from './theme-stack/resolve-stack';
export { resolveThemedValues } from './theme-stack/resolve-themed-values';
export { snapshotProfileSettings } from './theme-stack/snapshot-profile-settings';
export { stackPatch } from './theme-stack/stack-patch';
export { userOverrides } from './theme-stack/user-overrides';
export { vscodeThemeProfile } from './theme-stack/vscode-theme-profile';
