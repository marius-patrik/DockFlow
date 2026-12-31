import type { NamedInstance } from './type-system';

/** Named instances from variation axes (weight/width/optical presets). */
export function namedInstances(
  axes: Record<string, { min: number; default: number; max: number }>,
): NamedInstance[] {
  const out: NamedInstance[] = [
    {
      name: 'Regular',
      coordinates: Object.fromEntries(Object.entries(axes).map(([t, a]) => [t, a.default])),
    },
  ];
  const wght = axes.wght;
  if (wght) {
    for (const [name, value] of [
      ['Thin', 100],
      ['Light', 300],
      ['Medium', 500],
      ['Semibold', 600],
      ['Bold', 700],
      ['Black', 900],
    ] as const) {
      if (value >= wght.min && value <= wght.max)
        out.push({ name, coordinates: { ...out[0]?.coordinates, wght: value } });
    }
  }
  return out;
}
