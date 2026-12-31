/** Fix-forward work lands first when dev is red or a fix is waiting. */
export function queuePriority(branch: string): number {
  return /(^|\/)(ci|fix|efficiency|land-queue)|ci-fix|fix-/.test(branch) ? 0 : 1;
}
