/** Propagation delay: c/√εeff, εeff from the stackup dielectric (FR4 ≈ 4.2). */
export function delayPs(lengthMm: number, dielectricConstant = 4.2): number {
  return (lengthMm / 0.299792458) * Math.sqrt(dielectricConstant);
}
