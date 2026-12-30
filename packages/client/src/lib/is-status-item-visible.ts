export function isStatusItemVisible(hidden: readonly string[], id: string): boolean {
  return !hidden.includes(id);
}
