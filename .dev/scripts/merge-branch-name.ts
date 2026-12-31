export function mergeBranchName(subject: string): string | null {
  const match = subject.match(/^Merge branch '([^']+)'/);
  return match?.[1] ?? null;
}
