import type { ArtefactFinding } from './merge-artefacts';

// content is not keys at all.
export function checkYamlText(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const stack: { indent: number; keys: Map<string, number> }[] = [];
  let blockScalarIndent: number | null = null;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!.replace(/\r$/, '');
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (trimmed === '---' || trimmed === '...') {
      stack.length = 0;
      blockScalarIndent = null;
      continue;
    }
    const indent = raw.length - raw.trimStart().length;
    if (blockScalarIndent !== null) {
      if (indent > blockScalarIndent) continue;
      blockScalarIndent = null;
    }
    const isSequenceItem = trimmed === '-' || trimmed.startsWith('- ');
    const content = isSequenceItem ? trimmed.slice(1).trim() : trimmed;
    const match = /^(?:"([^"]+)"|'([^']+)'|([^:\s{[\]},][^:]*?))\s*:(?:\s+(.*))?$/.exec(content);
    if (!match) continue;
    const key = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (key === '<<') continue; // merge keys may repeat
    const effectiveIndent = isSequenceItem ? indent + 2 : indent;
    if (isSequenceItem) {
      while (stack.length && stack[stack.length - 1]!.indent >= effectiveIndent) stack.pop();
      stack.push({ indent: effectiveIndent, keys: new Map() });
    } else {
      while (stack.length && stack[stack.length - 1]!.indent > indent) stack.pop();
      if (!stack.length || stack[stack.length - 1]!.indent < indent)
        stack.push({ indent, keys: new Map() });
    }
    const mapping = stack[stack.length - 1]!.keys;
    const first = mapping.get(key);
    if (first !== undefined)
      findings.push({
        rule: 'duplicate-yaml-key',
        path: filePath,
        line: i + 1,
        detail: `duplicate key ${JSON.stringify(key)} also at line ${first} (later value silently wins)`,
      });
    else mapping.set(key, i + 1);
    const value = (match[4] ?? '').trim();
    if (/^[|>][+-]?\d*\s*(?:#.*)?$/.test(value)) blockScalarIndent = indent;
  }
  return findings;
}
