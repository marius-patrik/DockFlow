export function isReadonlyPath(paths: readonly string[], path: string | null): boolean {
  return path !== null && paths.includes(path);
}
