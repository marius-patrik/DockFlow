/** Move the switcher highlight by `delta`, wrapping at both ends. */
export function cycleMruIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((current + delta) % length) + length) % length;
}
