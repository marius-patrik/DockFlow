/** Next/previous copper layer, wrapping; unknown current starts at an end. */
export function cycleLayer(layers: string[], current: string, direction: 1 | -1): string {
  if (layers.length === 0) return current;
  const index = layers.indexOf(current);
  if (index < 0)
    return direction === 1 ? (layers[0] as string) : (layers[layers.length - 1] as string);
  return layers[(index + direction + layers.length) % layers.length] as string;
}
