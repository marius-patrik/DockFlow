import type { BlenderWorkspaces } from '../scene-types';
import { HEX } from './builtin-layouts';
import { str } from './str';

export function importTheme(
  state: BlenderWorkspaces,
  source: string,
): { ok: boolean; errors: string[]; applied: number } {
  const errors: string[] = [];
  let colors: Record<string, string> = {};
  let name = 'custom';
  const trimmed = source.trim();
  try {
    if (trimmed.startsWith('<')) {
      name = /<theme[^>]*name="([^"]+)"/.exec(trimmed)?.[1] ?? 'custom';
      for (const match of trimmed.matchAll(/<color\s+key="([^"]+)"\s+value="([^"]+)"\s*\/>/g)) {
        if (match[1] && match[2]) colors[match[1]] = match[2];
      }
      if (!Object.keys(colors).length) errors.push('no <color> entries found');
    } else {
      const parsed = JSON.parse(trimmed) as { name?: unknown; colors?: unknown };
      name = str(parsed.name) || 'custom';
      if (parsed.colors && typeof parsed.colors === 'object') {
        colors = parsed.colors as Record<string, string>;
      } else {
        errors.push('missing colors object');
      }
    }
  } catch {
    errors.push('theme source is not valid JSON or XML');
  }
  let applied = 0;
  for (const [key, value] of Object.entries(colors).slice(0, 128)) {
    if (typeof value === 'string' && HEX.test(value)) {
      state.theme.colors[key.slice(0, 60)] = value.toLowerCase();
      applied += 1;
    } else {
      errors.push(`invalid colour for ${key}`);
    }
  }
  if (applied > 0) state.theme.name = name.slice(0, 60);
  return { ok: applied > 0 && errors.length === 0, errors, applied };
}
