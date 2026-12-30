import type { CadPreferences } from '../cad-types';

/** Material/appearance a new design starts with (stock aluminium-6061 / none). */
export function cadNewDesignDefaults(prefs: CadPreferences): {
  bodyMaterialId: string;
  bodyAppearanceId?: string;
} {
  return {
    bodyMaterialId: prefs.defaultMaterialId.trim() || 'aluminium-6061',
    ...(prefs.defaultAppearanceId.trim()
      ? { bodyAppearanceId: prefs.defaultAppearanceId.trim() }
      : {}),
  };
}
