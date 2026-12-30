import type { TelemetryLevel } from './resolve-settings-batch4';

export function resolveTelemetryLevel(value: unknown): TelemetryLevel {
  return value === 'error' || value === 'crash' || value === 'all' ? value : 'off';
}
