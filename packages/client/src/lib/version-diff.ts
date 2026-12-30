export function versionDiff(
  beforeIds: number[],
  afterIds: number[],
): { added: number[]; removed: number[]; reordered: boolean } {
  const before = new Set(beforeIds);
  const after = new Set(afterIds);
  const added = afterIds.filter((id) => !before.has(id));
  const removed = beforeIds.filter((id) => !after.has(id));
  const commonBefore = beforeIds.filter((id) => after.has(id));
  const commonAfter = afterIds.filter((id) => before.has(id));
  return {
    added,
    removed,
    reordered: commonBefore.some((id, index) => commonAfter[index] !== id),
  };
}
