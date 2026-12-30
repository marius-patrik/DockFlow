export function resolveEditorLanguage(
  overrides: Record<string, string>,
  path: string,
  detected: string,
): string {
  return overrides[path] ?? detected;
}
