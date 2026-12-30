/** Escape a column name for use inside structured references. */
export function escapeColumnName(name: string): string {
  return name.replace(/([[\]@#'])/g, "'$1");
}
