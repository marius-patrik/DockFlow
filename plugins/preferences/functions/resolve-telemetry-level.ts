import type { TelemetryLevel } from '@dockflow/lib/workbench-options/resolve-settings-batch4';

export function resolveTelemetryLevel(value: unknown): TelemetryLevel {
  return value === 'error' || value === 'crash' || value === 'all' ? value : 'off';
}
