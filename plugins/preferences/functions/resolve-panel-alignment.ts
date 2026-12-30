import type { PanelAlignment } from '@dockflow/lib/workbench-options/resolve-settings-batch3';

export function resolvePanelAlignment(value: unknown): PanelAlignment {
  return value === 'left' || value === 'center' || value === 'right' ? value : 'justify';
}
