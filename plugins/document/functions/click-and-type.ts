/**
 * Click-and-type: double-clicking empty page area sets alignment and
 * tab stops from the click's horizontal position (Word behaviour).
 */
export function clickAndType(xRatio: number): {
  alignment: 'left' | 'center' | 'right';
  tabStops: number[];
} {
  if (xRatio < 0.33) return { alignment: 'left', tabStops: [Math.round(xRatio * 100) / 100] };
  if (xRatio > 0.67) return { alignment: 'right', tabStops: [] };
  return { alignment: 'center', tabStops: [] };
}
