/**
 * `explorer.fileNesting.patterns`: `;`-separated
 * `parentGlob = childGlob, childGlob…` entries (VS Code uses an object;
 * Dockflow settings are scalar). Child globs may contain `${capture}`,
 * the text the parent glob's single `*` matched.
 */
export interface FileNestingPattern {
  parent: string;
  children: string[];
}

/** VS Code's default nesting patterns in Dockflow's text form. */
export const DEFAULT_FILE_NESTING_PATTERNS =
  `*.ts = \${capture}.js, \${capture}.d.ts, \${capture}.js.map; ` +
  `*.js = \${capture}.js.map, \${capture}.min.js, \${capture}.d.ts; ` +
  `*.jsx = \${capture}.js; *.tsx = \${capture}.ts; ` +
  'tsconfig.json = tsconfig.*.json; ' +
  'package.json = package-lock.json, yarn.lock, pnpm-lock.yaml, bun.lockb; ' +
  `*.css = \${capture}.css.map; *.scss = \${capture}.css; ` +
  `*.sass = \${capture}.css; *.less = \${capture}.css`;

export function parseFileNestingPatterns(value: unknown): FileNestingPattern[] {
  if (typeof value !== 'string') return [];
  const patterns: FileNestingPattern[] = [];
  for (const entry of value.split(';')) {
    const eq = entry.indexOf('=');
    if (eq <= 0) continue;
    const parent = entry.slice(0, eq).trim();
    const children = entry
      .slice(eq + 1)
      .split(',')
      .map((child) => child.trim())
      .filter((child) => child.length > 0);
    if (!parent || children.length === 0) continue;
    patterns.push({ parent, children });
  }
  return patterns.slice(0, 64);
}
