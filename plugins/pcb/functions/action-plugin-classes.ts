import type { PluginCommand } from './scripting';

/** Find `class X(pcbnew.ActionPlugin)` definitions in Python source. */
export function actionPluginClasses(source: string, entry: string): PluginCommand[] {
  const commands: PluginCommand[] = [];
  const classRe = /^class\s+(\w+)\s*\(([^)]*)\)\s*:/gm;
  for (const match of source.matchAll(classRe)) {
    if (!/(^|[,\s])(\w+\.)?ActionPlugin\b/.test(match[2] ?? '')) continue;
    const className = match[1] ?? '';
    const body = source.slice(match.index, match.index + 4000);
    const nameMatch = body.match(/self\.name\s*=\s*["']([^"']+)["']/);
    const descMatch = body.match(/self\.description\s*=\s*["']([^"']+)["']/);
    commands.push({
      name: nameMatch?.[1] ?? className,
      description: descMatch?.[1] ?? '',
      entry,
      className,
      showToolbarButton: !/self\.show_toolbar_button\s*=\s*False/.test(body),
    });
  }
  return commands;
}
