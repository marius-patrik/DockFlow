import type { PageSetup } from '@dockflow/lib/document-types';
import { clamp } from './layout-clamp';

/** Extra margin the gutter adds, by position. */
export function gutterMarginAdjust(setup: Pick<PageSetup, 'gutterCm' | 'gutterPosition'>): {
  leftCm: number;
  topCm: number;
} {
  const gutter = clamp(setup.gutterCm, 0, 0, 5);
  return setup.gutterPosition === 'top'
    ? { leftCm: 0, topCm: gutter }
    : { leftCm: gutter, topCm: 0 };
}
