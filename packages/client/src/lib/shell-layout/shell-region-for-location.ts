import type { ShellRegionId } from './shell-element-catalogue';

/** Location setting value -> shell region (null = not placed in chrome). */
export function shellRegionForLocation(value: unknown): ShellRegionId | null {
  if (value === 'header' || value === 'titlebar') return 'titlebar';
  if (value === 'statusbar' || value === 'sidebar') return value;
  return null;
}
