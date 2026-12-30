/** Files Biome can check (pure, unit-tested). */
export function checkableFiles(files: string[]): string[] {
  return files.filter((f) => /\.(ts|tsx|js|jsx|json|css)$/.test(f));
}
