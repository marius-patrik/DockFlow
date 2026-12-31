export function normalize(v: [number, number, number], label: string): [number, number, number] {
  const length = Math.hypot(...v);
  if (length < 1e-12) throw new Error(`${label} must be a non-zero vector`);
  return [v[0] / length, v[1] / length, v[2] / length];
}
