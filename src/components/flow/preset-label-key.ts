/** i18n key naming a diagram style preset. */
export function presetLabelKey(presetId: string): string {
  return `diagramPanel.preset${presetId.charAt(0).toUpperCase()}${presetId.slice(1)}`;
}
