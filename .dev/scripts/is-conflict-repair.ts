export function isConflictRepair(subject: string): boolean {
  return /\b(fused|union[- ]resolv|conflict|unfuse|merge[- ]repair)\b/i.test(subject);
}
