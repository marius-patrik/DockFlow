/** Label ids to add/remove to reach `desired` from `current` (deduped). */
export function labelDiff(current: string[], desired: string[]) {
  const currentSet = new Set(current);
  const desiredSet = new Set(desired);
  return {
    add: [...desiredSet].filter((id) => !currentSet.has(id)),
    remove: [...currentSet].filter((id) => !desiredSet.has(id)),
  };
}
