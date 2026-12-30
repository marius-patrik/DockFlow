export function correlation(a: number[], b: number[]): number {
  const meanA = a.reduce((x, y) => x + y, 0) / a.length;
  const meanB = b.reduce((x, y) => x + y, 0) / b.length;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < a.length; i++) {
    num += ((a[i] ?? 0) - meanA) * ((b[i] ?? 0) - meanB);
    denA += ((a[i] ?? 0) - meanA) ** 2;
    denB += ((b[i] ?? 0) - meanB) ** 2;
  }
  return denA > 0 && denB > 0 ? num / Math.sqrt(denA * denB) : 0;
}
