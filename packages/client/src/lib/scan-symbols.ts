import type { EditorSymbol } from '@dockflow/plugin-code/functions/outline';

export function scanSymbols(content: string): EditorSymbol[] {
  const symbols: EditorSymbol[] = [];
  const patterns: Array<[RegExp, string]> = [
    [/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/, 'function'],
    [/^\s*(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/, 'class'],
    [/^\s*(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)/, 'interface'],
    [/^\s*(?:export\s+)?type\s+([A-Za-z_$][\w$]*)\s*[=<]/, 'type'],
    [/^\s*(?:export\s+)?enum\s+([A-Za-z_$][\w$]*)/, 'enum'],
    [/^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*[:=]/, 'const'],
    [/^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/, 'function'],
    [/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+([A-Za-z_]\w*)/, 'function'],
    [/^\s*(?:pub(?:\([^)]*\))?\s+)?struct\s+([A-Za-z_]\w*)/, 'struct'],
    [/^\s*(?:pub(?:\([^)]*\))?\s+)?trait\s+([A-Za-z_]\w*)/, 'trait'],
    [/^\s*impl(?:<[^>]*>)?\s+(?:[\w:]+\s+for\s+)?([A-Za-z_]\w*)/, 'impl'],
    [/^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/, 'function'],
    [/^\s*(?:function\s+)?([A-Za-z_]\w*)\s*\(\s*\)\s*\{/, 'function'],
    [/^(#{1,6})\s+(.+?)\s*#*$/, 'heading'],
  ];
  const lines = content.split('\n', 5000);
  lines.forEach((text, index) => {
    for (const [pattern, kind] of patterns) {
      const match = pattern.exec(text);
      if (match) {
        if (kind === 'heading') {
          symbols.push({
            name: match[2] ?? '',
            kind,
            line: index + 1,
            depth: (match[1] ?? '').length,
          });
        } else {
          symbols.push({ name: match[1] ?? '', kind, line: index + 1, depth: 0 });
        }
        break;
      }
    }
  });
  return symbols;
}
