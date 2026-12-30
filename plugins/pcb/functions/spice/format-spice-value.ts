export function formatSpiceValue(value: number): string {
  if (value === 0) return '0';
  const units: Array<[number, string]> = [
    [1e12, 'T'],
    [1e9, 'G'],
    [1e6, 'Meg'],
    [1e3, 'k'],
    [1, ''],
    [1e-3, 'm'],
    [1e-6, 'u'],
    [1e-9, 'n'],
    [1e-12, 'p'],
    [1e-15, 'f'],
  ];
  const abs = Math.abs(value);
  for (const [factor, suffix] of units) {
    if (abs >= factor * 0.9995) {
      const scaled = value / factor;
      return `${Number(scaled.toPrecision(6))}${suffix}`;
    }
  }
  return value.toExponential(3);
}
