/**
 * Display zones (slice 8): virtual monitors inside the viewport —
 * FancyZones-style regions a floating window can snap to and move
 * between, the stepping stone to real multi-monitor parity. Pure
 * geometry; the runtime in layout.ts owns placement + persistence.
 */

export type DisplayZoneLayoutId = 'single' | 'halves' | 'thirds' | 'quadrants' | 'main-side';

export const DISPLAY_ZONE_LAYOUTS: Array<{ id: DisplayZoneLayoutId; label: string }> = [
  { id: 'single', label: 'Single display' },
  { id: 'halves', label: 'Two halves' },
  { id: 'thirds', label: 'Three columns' },
  { id: 'quadrants', label: 'Quadrants' },
  { id: 'main-side', label: 'Main + side' },
];
