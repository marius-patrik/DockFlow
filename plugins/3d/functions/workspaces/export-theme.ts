import type { BlenderWorkspaces } from '../scene-types';

export function exportTheme(state: BlenderWorkspaces, format: 'json' | 'xml'): string {
  if (format === 'json') {
    return JSON.stringify({ name: state.theme.name, colors: state.theme.colors }, null, 2);
  }
  const rows = Object.entries(state.theme.colors)
    .map(([key, value]) => `  <color key="${key}" value="${value}"/>`)
    .join('\n');
  return `<theme name="${state.theme.name}">\n${rows}\n</theme>`;
}
