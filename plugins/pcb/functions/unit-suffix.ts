/** Unit suffix letter: 1→A … 26→Z, 27→AA. */
export function unitSuffix(unit: number): string {
  let value = Math.max(1, Math.floor(unit));
  let suffix = '';
  while (value > 0) {
    value--;
    suffix = String.fromCharCode(65 + (value % 26)) + suffix;
    value = Math.floor(value / 26);
  }
  return suffix;
}
