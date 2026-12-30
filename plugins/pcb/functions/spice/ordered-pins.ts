/** Order placed pins the way SPICE expects for the device class. */
export function orderedPins(
  reference: string,
  pins: Array<{ number: string; name: string }>,
  pinMap?: number[],
): number[] {
  if (pinMap && pinMap.length > 0)
    return pinMap.filter((index) => index >= 0 && index < pins.length);
  const byName = (names: string[]) =>
    names
      .map((name) => pins.findIndex((pin) => pin.name.toUpperCase() === name))
      .filter((index) => index >= 0);
  const letter = reference.charAt(0).toUpperCase();
  let preferred: number[] = [];
  if (letter === 'D') preferred = byName(['A', 'K']);
  else if (letter === 'Q') preferred = byName(['C', 'B', 'E']);
  else if (letter === 'M') preferred = byName(['D', 'G', 'S', 'B']);
  else if (letter === 'U' || letter === 'X') preferred = byName(['+', '-', 'OUT', 'V+', 'V-']);
  if (preferred.length >= 2 && preferred.length === pins.length) return preferred;
  if (preferred.length >= 2) {
    const rest = pins.map((_, index) => index).filter((index) => !preferred.includes(index));
    return [...preferred, ...rest];
  }
  return pins.map((_, index) => index);
}
