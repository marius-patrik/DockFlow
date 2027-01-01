/**
 * Playwright ariaSnapshot YAML -> A11ySnapshotNode tree (issue #1735).
 * `page.accessibility.snapshot()` was removed in Playwright 1.57 and
 * CI pins playwright-core 1.66, so live introspection goes through
 * `locator.ariaSnapshot()` and this parser. Format per line:
 * indentation = depth, `- role "name" [disabled] [checked]`, text
 * nodes as `- text: value`. Unknown shapes fail closed by name —
 * silently dropping a control would fake frontier-empty.
 */
import type { A11ySnapshotNode } from './runner';

const LINE = /^(\s*)- ([a-z]+)(?: "((?:[^"\\]|\\.)*)")?((?: \[[^\]]+\])*)(?:: ?(.*))?$/;

export function parseAriaSnapshot(yaml: string): A11ySnapshotNode | null {
  const roots: A11ySnapshotNode[] = [];
  const stack: { depth: number; node: A11ySnapshotNode }[] = [];
  for (const rawLine of yaml.split('\n')) {
    if (!rawLine.trim()) continue;
    const match = LINE.exec(rawLine);
    if (!match) throw new Error(`aria-snapshot: unparseable line ${JSON.stringify(rawLine)}`);
    const [, indent, role, quotedName, attrs, textValue] = match as unknown as [
      string,
      string,
      string,
      string | undefined,
      string,
      string | undefined,
    ];
    const depth = Math.floor((indent?.length ?? 0) / 2);
    const node: A11ySnapshotNode = { role: role as string };
    if (quotedName !== undefined)
      node.name = quotedName.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    else if (textValue !== undefined && role === 'text') node.name = textValue;
    for (const attr of (attrs ?? '').matchAll(/\[([^\]=]+)(?:=([^\]]+))?\]/g)) {
      const [, key, value] = attr as unknown as [string, string, string | undefined];
      if (key === 'disabled') node.disabled = true;
      else if (key === 'checked') node.checked = value === 'mixed' ? 'mixed' : true;
      else if (key === 'expanded') node.expanded = value !== 'false';
      else if (key === 'selected') node.selected = true;
      // level/active/ref/cursor etc. carry no action semantics here.
    }
    while (stack.length > 0 && (stack[stack.length - 1]?.depth ?? -1) >= depth) stack.pop();
    const parent = stack[stack.length - 1]?.node;
    if (parent) {
      parent.children = parent.children ?? [];
      parent.children.push(node);
    } else roots.push(node);
    stack.push({ depth, node });
  }
  if (roots.length === 0) return null;
  if (roots.length === 1) return roots[0] as A11ySnapshotNode;
  return { role: 'generic', children: roots };
}
