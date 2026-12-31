/** Click selection semantics: plain replaces, shift toggles. */
export function applyClickSelection(
  current: string[],
  picked: string | null,
  shift: boolean,
): string[] {
  if (!picked) return shift ? current : [];
  if (!shift) return [picked];
  return current.includes(picked) ? current.filter((id) => id !== picked) : [...current, picked];
}
