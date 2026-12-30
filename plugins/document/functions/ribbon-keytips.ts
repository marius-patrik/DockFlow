/** Unique Alt keytip letter per label, first free letter wins. */
export function ribbonKeytips(labels: string[]): Record<string, string> {
  const used = new Set<string>();
  const tips: Record<string, string> = {};
  for (const label of labels) {
    const letters = label.toUpperCase().replace(/[^A-Z0-9]/g, '');
    let tip = [...letters].find((letter) => !used.has(letter));
    if (!tip) {
      tip = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].find((letter) => !used.has(letter));
    }
    if (tip) {
      used.add(tip);
      tips[label] = tip;
    }
  }
  return tips;
}
