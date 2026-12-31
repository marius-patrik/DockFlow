import type { BorderPreset } from '@dockflow/lib/document/paragraph-format';

export function borderSides(
  preset: BorderPreset | null,
): Array<'top' | 'right' | 'bottom' | 'left'> {
  if (!preset) return [];
  if (preset === 'all' || preset === 'outside') return ['top', 'right', 'bottom', 'left'];
  return [preset];
}
