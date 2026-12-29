/**
 * VS Code settings.json import (UX §1): JSONC in, a previewable patch
 * of Dockflow settings out. Only keys Dockflow actually has are
 * mapped; everything else is reported as skipped, never silently
 * dropped, so the preview is the whole truth before applying.
 */
export interface VscodeImportPreview {
  patch: Record<string, unknown>;
  mapped: { vscodeKey: string; dockflowKey: string; value: unknown }[];
  skipped: string[];
  theme: string | null;
}

const DIRECT_KEYS = [
  'editor.fontSize',
  'editor.fontFamily',
  'editor.tabSize',
  'editor.insertSpaces',
  'editor.wordWrap',
  'editor.formatOnSave',
  'editor.lineHeight',
  'editor.cursorStyle',
  'editor.cursorBlinking',
  'editor.renderWhitespace',
  'editor.smoothScrolling',
  'editor.scrollBeyondLastLine',
  'editor.detectIndentation',
  'editor.rulers',
  'workbench.treeIndent',
] as const;

function stripJsonc(text: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] ?? '';
    const next = text[i + 1] ?? '';
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (ch === '/' && next === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
    } else out += ch;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}

export function parseVscodeSettings(text: string): VscodeImportPreview {
  const parsed = JSON.parse(stripJsonc(text)) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new Error('Not a VS Code settings file (expected a JSON object)');
  const patch: Record<string, unknown> = {};
  const mapped: VscodeImportPreview['mapped'] = [];
  const skipped: string[] = [];
  let theme: string | null = null;
  for (const [key, value] of Object.entries(parsed)) {
    if (key === 'workbench.colorTheme' && typeof value === 'string') {
      theme = value;
      continue;
    }
    if (key === 'editor.minimap.enabled' && typeof value === 'boolean') {
      patch['editor.minimap'] = value;
      mapped.push({ vscodeKey: key, dockflowKey: 'editor.minimap', value });
      continue;
    }
    if ((DIRECT_KEYS as readonly string[]).includes(key)) {
      patch[key] = value;
      mapped.push({ vscodeKey: key, dockflowKey: key, value });
      continue;
    }
    skipped.push(key);
  }
  return { patch, mapped, skipped, theme };
}
