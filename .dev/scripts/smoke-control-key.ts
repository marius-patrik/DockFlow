import type { SmokeControl } from './client-smoke-plan';

/**
 * Dedupe key across the whole smoke run: shell chrome is clicked
 * once, not once per panel (24 panels re-clicking the same titlebar
 * /statusbar buttons was the smoke's growth path past its CI cap);
 * panel controls dedupe per panel, toolbar actions per active panel
 * because the same label is a different action there.
 */
export function smokeControlKey(control: SmokeControl, panelTitle: string): string {
  if (control.scope === 'panel') return `panel:${control.panelId ?? panelTitle}:${control.label}`;
  if (control.scope === 'toolbar') return `toolbar:${panelTitle}:${control.label}`;
  return `shell:${control.label}`;
}
