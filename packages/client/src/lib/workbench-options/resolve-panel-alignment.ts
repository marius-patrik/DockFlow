import type { PanelAlignment } from './resolve-settings-batch3';

export function resolvePanelAlignment(value: unknown): PanelAlignment {
  return value === 'left' || value === 'center' || value === 'right' ? value : 'justify';
}
