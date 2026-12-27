/**
 * Renamed setting keys: old name -> current name. Old names are read
 * aliases only (stored records, imported profiles, per-profile
 * snapshots); everything writes the current name. See
 * docs/plans/settings-cleanup.md.
 */
export const SETTING_KEY_ALIASES: Readonly<Record<string, string>> = {
  'general.pinnedDockLabels': 'general.activityBarLabels',
  'general.pinnedActivityBarSide': 'general.activityBarSide',
  'pdf.defaultZoom': 'document.pdfDefaultZoom',
  'pdf.invertInDarkMode': 'document.pdfInvertInDarkMode',
};
