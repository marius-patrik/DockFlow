import type { EasingCurve } from './types';

/** Named easing presets offered by the structured easing editor. */
export const EASING_PRESETS: { label: string; value: string; curve: EasingCurve }[] = [
  { label: 'Linear', value: 'linear', curve: { x1: 0, y1: 0, x2: 1, y2: 1 } },
  { label: 'Ease', value: 'ease', curve: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 } },
  { label: 'Ease in', value: 'ease-in', curve: { x1: 0.42, y1: 0, x2: 1, y2: 1 } },
  { label: 'Ease out', value: 'ease-out', curve: { x1: 0, y1: 0, x2: 0.58, y2: 1 } },
  { label: 'Ease in-out', value: 'ease-in-out', curve: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 } },
  {
    label: 'Standard',
    value: 'cubic-bezier(0.4, 0, 0.2, 1)',
    curve: { x1: 0.4, y1: 0, x2: 0.2, y2: 1 },
  },
  {
    label: 'Emphasized',
    value: 'cubic-bezier(0.2, 0, 0, 1)',
    curve: { x1: 0.2, y1: 0, x2: 0, y2: 1 },
  },
  {
    label: 'Spring',
    value: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    curve: { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 },
  },
];
