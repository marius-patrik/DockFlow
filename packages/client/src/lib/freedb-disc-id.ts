/** freedb/CDDB disc id from track start offsets (seconds) + total length. */
export function freedbDiscId(trackStartsSec: number[], totalSec: number): string {
  const digitSum = (n: number) =>
    String(n)
      .split('')
      .reduce((s, d) => s + Number(d), 0);
  const checksum = trackStartsSec.reduce((s, t) => s + digitSum(Math.floor(t) + 2), 0) % 255;
  const leadOut = Math.floor(totalSec) + 2;
  const first = Math.floor(trackStartsSec[0] ?? 0) + 2;
  const id = ((checksum << 24) | ((leadOut - first) << 8) | trackStartsSec.length) >>> 0;
  return id.toString(16).padStart(8, '0');
}
