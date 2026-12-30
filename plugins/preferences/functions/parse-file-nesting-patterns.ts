import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * `explorer.fileNesting.patterns`: `;`-separated
 * `parentGlob: childGlob, childGlob…` entries (the schema default's
 * format; the legacy `parentGlob = childGlob…` spelling and a JSON
 * object string/object value are also accepted, matching
 * `nest-explorer-entries`). Child globs may contain `${capture}`,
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
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.entries(value as Record<string, unknown>)
      .map(([parent, children]) => ({
        parent: parent.trim(),
        children: (Array.isArray(children) ? children : [children]).filter(
          (child): child is string => typeof child === 'string' && child.trim().length > 0,
        ),
      }))
      .filter((pattern) => pattern.parent && pattern.children.length > 0)
      .slice(0, 64);
  }
  if (typeof value !== 'string') return [];
  const trimmed = value.trim();
  if (trimmed.startsWith('{')) {
    try {
      return parseFileNestingPatterns(JSON.parse(trimmed) as unknown);
    } catch (error) {
      ignoreCaughtError(
        'parse file nesting patterns',
        error,
        'a non-JSON nesting setting reads as no patterns',
      );
      return [];
    }
  }
  const patterns: FileNestingPattern[] = [];
  for (const entry of value.split(';')) {
    const sep = entry.search(/[=:]/);
    if (sep <= 0) continue;
    const parent = entry.slice(0, sep).trim();
    const children = entry
      .slice(sep + 1)
      .split(',')
      .map((child) => child.trim())
      .filter((child) => child.length > 0);
    if (!parent || children.length === 0) continue;
    patterns.push({ parent, children });
  }
  return patterns.slice(0, 64);
}
