/** KiCad layer ids: F.Cu 0, B.Cu 2, In1.Cu 4, In2.Cu 6, … In30.Cu 62. */
export function copperLayerId(name: string): number {
  if (name === 'F.Cu') return 0;
  if (name === 'B.Cu') return 2;
  const inner = /^In(\d+)\.Cu$/.exec(name);
  return inner ? 2 + 2 * Number(inner[1]) : 0;
}
