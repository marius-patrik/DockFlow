export function copperLayerNames(count: number): string[] {
  const clamped = Math.min(32, Math.max(1, Math.round(count)));
  if (clamped === 1) return ['F.Cu'];
  const names = ['F.Cu'];
  for (let i = 1; i <= clamped - 2; i++) names.push(`In${i}.Cu`);
  names.push('B.Cu');
  return names;
}
