import type { VectorPreferences } from './workspace';

/**
 * General preferences (§23): tool tips off suppresses the tooltip
 * entirely (undefined renders no Tip); rich tool tips append the
 * shortcut/detail, plain tool tips show the label alone.
 */
export function resolveVectorToolTip(
  prefs: VectorPreferences,
  label: string,
  detail?: string,
): string | undefined {
  if (!prefs.general.toolTips) return undefined;
  if (prefs.general.richToolTips && detail) return `${label} (${detail})`;
  return label;
}
