import type { SlideTheme } from './slide-model';

/**
 * A fill swatch's identity is its slot, not its colour value: distinct
 * slots legitimately share a colour (Mono's accent and text are both
 * #000000; Forest's accent is the fixed green #16a34a; Ocean's accent is
 * the fixed cyan #0891b2), so lists keyed by colour collide in React.
 * Key swatch lists by `slot` and keep every entry.
 */
export interface FillSwatch {
  slot: string;
  color: string;
}

export function themeFillSwatches(
  theme: Pick<SlideTheme, 'accent' | 'text' | 'background'>,
): FillSwatch[] {
  return [
    { slot: 'accent', color: theme.accent },
    { slot: 'text', color: theme.text },
    { slot: 'background', color: theme.background },
    { slot: 'green', color: '#16a34a' },
    { slot: 'amber', color: '#f59e0b' },
    { slot: 'red', color: '#dc2626' },
    { slot: 'purple', color: '#9333ea' },
    { slot: 'cyan', color: '#0891b2' },
  ];
}

export const STANDARD_FILL_SWATCHES: FillSwatch[] = [
  { slot: 'black', color: '#000000' },
  { slot: 'dark-gray', color: '#404040' },
  { slot: 'gray', color: '#808080' },
  { slot: 'light-gray', color: '#c0c0c0' },
  { slot: 'white', color: '#ffffff' },
  { slot: 'dark-red', color: '#c00000' },
  { slot: 'red', color: '#ff0000' },
  { slot: 'orange', color: '#ffc000' },
  { slot: 'yellow', color: '#ffff00' },
  { slot: 'light-green', color: '#92d050' },
  { slot: 'green', color: '#00b050' },
  { slot: 'light-blue', color: '#00b0f0' },
  { slot: 'blue', color: '#0070c0' },
  { slot: 'dark-blue', color: '#002060' },
  { slot: 'purple', color: '#7030a0' },
];
