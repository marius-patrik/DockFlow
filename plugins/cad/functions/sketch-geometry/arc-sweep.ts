/** Signed sweep a0→a1 that passes through am. */
export function arcSweep(a0: number, am: number, a1: number): number {
  const norm = (x: number) => {
    let v = x % (2 * Math.PI);
    if (v > Math.PI) v -= 2 * Math.PI;
    if (v < -Math.PI) v += 2 * Math.PI;
    return v;
  };
  let sweep = norm(a1 - a0);
  const mid = norm(am - a0);
  const passes =
    sweep === 0 ||
    (Math.sign(mid) === Math.sign(sweep) && Math.abs(mid) <= Math.abs(sweep) + 1e-9) ||
    Math.abs(Math.abs(sweep) - Math.PI) < 1e-9;
  if (!passes) sweep = sweep > 0 ? sweep - 2 * Math.PI : sweep + 2 * Math.PI;
  // Semicircle: direction decided by which side the mid point is on
  if (Math.abs(Math.abs(sweep) - Math.PI) < 1e-9 && Math.sign(mid) !== 0) {
    sweep = Math.sign(mid) * Math.PI;
    if (Math.abs(mid) > Math.PI / 2 && Math.sign(norm(am - a0)) !== Math.sign(sweep))
      sweep = -sweep;
  }
  return sweep;
}
