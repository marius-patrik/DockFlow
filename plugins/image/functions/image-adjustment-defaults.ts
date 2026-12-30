/**
 * Save Defaults for adjustments (Shadows/Highlights, HDR Toning):
 * per-account saved parameters merge over the built-ins and seed
 * every new adjustment layer of that type. Pure shaping here;
 * persistence is server-side beside the account's image documents.
 */
export { BUILTIN_ADJUSTMENT_DEFAULTS } from './image-adjustment-defaults/builtin-adjustment-defaults';
export { normalizeAdjustmentDefaults } from './image-adjustment-defaults/normalize-adjustment-defaults';
