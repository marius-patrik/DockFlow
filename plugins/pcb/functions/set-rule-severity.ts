import type { ErcSettings } from './schematic';

export function setRuleSeverity(
  settings: ErcSettings,
  rule: string,
  severity: 'error' | 'warning' | 'ignore' | 'default',
): ErcSettings {
  const severities = { ...settings.severities };
  if (severity === 'default') delete severities[rule];
  else severities[rule] = severity;
  return { ...settings, severities };
}
