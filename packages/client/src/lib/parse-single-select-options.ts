import {
  OPTION_COLORS,
  type ProjectOptionColor,
} from '@dockflow/plugin-forge/functions/github-projects';

export function parseSingleSelectOptions(
  text: string,
): Array<{ name: string; description: string; color: ProjectOptionColor }> {
  const seen = new Set<string>();
  const options: Array<{ name: string; description: string; color: ProjectOptionColor }> = [];
  for (const line of text.split('\n')) {
    const [rawName = '', ...rest] = line.split('|');
    const name = rawName.trim().slice(0, 100);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    options.push({
      name,
      description: rest.join('|').trim().slice(0, 255),
      color: OPTION_COLORS[options.length % OPTION_COLORS.length] ?? 'GRAY',
    });
    if (options.length >= 50) break;
  }
  return options;
}
