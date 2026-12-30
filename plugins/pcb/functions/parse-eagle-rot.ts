/** Eagle rotation string (`R90`, `MR180`, `S R45`) → angle + mirror flag. */
export function parseEagleRot(rot: string | undefined): { angle: number; mirror: boolean } {
  const value = (rot ?? '').toUpperCase();
  const angle = Number(value.match(/R(-?[\d.]+)/)?.[1] ?? 0);
  return { angle: Number.isFinite(angle) ? angle : 0, mirror: value.includes('M') };
}
