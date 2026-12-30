/** Layouts/Masters/Themes (slice 22, §12): master + layout definitions,
 * placeholder editing, propagation, handout/notes masters, defaults. */

/** Split into declaration parts under ./slide-masters/ so no single file is a god-file. */
export { applyLayoutDefToSlide } from './slide-masters/apply-layout-def-to-slide';
export { applyMaster } from './slide-masters/apply-master';
export { applyMasterBackgroundStyle } from './slide-masters/apply-master-background-style';
export { applyMasterTheme } from './slide-masters/apply-master-theme';
export { backgroundStyle12 } from './slide-masters/background-style12';
export { createSlideFromLayoutDef } from './slide-masters/create-slide-from-layout-def';
export { deleteLayout } from './slide-masters/delete-layout';
export { deleteMaster } from './slide-masters/delete-master';
export { deleteUnusedMasters } from './slide-masters/delete-unused-masters';
export { duplicateLayout } from './slide-masters/duplicate-layout';
export { duplicateMaster } from './slide-masters/duplicate-master';
export { ensureHandoutMaster } from './slide-masters/ensure-handout-master';
export { ensureMasters } from './slide-masters/ensure-masters';
export { ensureNotesMaster } from './slide-masters/ensure-notes-master';
export { insertLayout } from './slide-masters/insert-layout';
export { insertMaster } from './slide-masters/insert-master';
export { insertPlaceholder } from './slide-masters/insert-placeholder';
export { masterCatalogue } from './slide-masters/master-catalogue';
export { mastersSummary } from './slide-masters/masters-summary';
export { movePlaceholder } from './slide-masters/move-placeholder';
export { PLACEHOLDER_TYPES } from './slide-masters/part-01';
export { propagateMaster } from './slide-masters/propagate-master';
export { removePlaceholder } from './slide-masters/remove-placeholder';
export { renameLayout } from './slide-masters/rename-layout';
export { renameMaster } from './slide-masters/rename-master';
export { setDefaultStyle } from './slide-masters/set-default-style';
export { setLayoutGallery } from './slide-masters/set-layout-gallery';
export { setMasterPreserve } from './slide-masters/set-master-preserve';
export { setPlaceholderPrompt } from './slide-masters/set-placeholder-prompt';
export { updateHandoutMaster } from './slide-masters/update-handout-master';
export { updateNotesMaster } from './slide-masters/update-notes-master';
export { withDefaultStyle } from './slide-masters/with-default-style';
