/** Table eraser: drop the divider nearest the click fraction. */
export function eraseNearestDivider(dividers: number[], at: number): number[] {
  if (!dividers.length) return dividers;
  let nearest = 0;
  for (let i = 1; i < dividers.length; i++) {
    if (Math.abs((dividers[i] ?? 0) - at) < Math.abs((dividers[nearest] ?? 0) - at)) nearest = i;
  }
  return dividers.filter((_, i) => i !== nearest);
}
