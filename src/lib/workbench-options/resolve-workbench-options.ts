/**
 * Workbench/window settings (settings.yaml `workbench.*` / `window.*`)
 * resolved to typed values with stock Dockflow fallbacks. Pure so the
 * settings contract is unit-testable; consumers are `applySettings`
 * (font aliasing, colour-scheme detection, window title), the file
 * tree (indent + guides) and Dockview tabs (label format).
 */
export interface WorkbenchOptions {
  treeIndent: number;
  treeRenderIndentGuides: 'none' | 'always' | 'onHover';
  fontAliasing: 'default' | 'antialiased' | 'none';
  editorLabelFormat: 'short' | 'medium' | 'long';
  windowTitle: string;
  autoDetectColorScheme: boolean;
}

function choice<T extends string>(
  values: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = values[key];
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function resolveWorkbenchOptions(values: Record<string, unknown>): WorkbenchOptions {
  const indent = values['workbench.treeIndent'];
  const title = values['window.title'];
  return {
    treeIndent:
      typeof indent === 'number' && Number.isFinite(indent)
        ? Math.min(Math.max(Math.round(indent), 4), 40)
        : 14,
    treeRenderIndentGuides: choice(
      values,
      'workbench.treeRenderIndentGuides',
      ['none', 'always', 'onHover'],
      'none',
    ),
    fontAliasing: choice(
      values,
      'workbench.fontAliasing',
      ['default', 'antialiased', 'none'],
      'default',
    ),
    editorLabelFormat: choice(
      values,
      'workbench.editorLabelFormat',
      ['short', 'medium', 'long'],
      'short',
    ),
    windowTitle: typeof title === 'string' ? title.trim() : '',
    autoDetectColorScheme: values['window.autoDetectColorScheme'] === true,
  };
}
