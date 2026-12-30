export const isCodePath = (relPath: string) =>
  /\.(?:ts|tsx|js|jsx|mts|cts|mjs|cjs)$/i.test(relPath);
