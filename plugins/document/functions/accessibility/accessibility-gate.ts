import type { A11yReport } from './a11y-report-types';
import { normalizeA11ySettings } from './normalize-a11y-settings';

export function accessibilityGate(
  report: A11yReport,
  settingsInput: unknown,
  action: 'save' | 'export',
): { remind: boolean; message: string } {
  const settings = normalizeA11ySettings(settingsInput);
  const enabled = action === 'save' ? settings.checkOnSave : settings.checkOnExport;
  const { errors, warnings } = report.summary;
  if (!enabled || (errors === 0 && warnings === 0)) return { remind: false, message: '' };
  return {
    remind: true,
    message: `Accessibility: ${errors} errors and ${warnings} warnings before ${action === 'save' ? 'saving' : 'exporting'}.`,
  };
}
