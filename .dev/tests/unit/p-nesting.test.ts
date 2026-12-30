import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Hydration gate: <p> may only contain phrasing content. A <div> (or any
 * block element) inside <p> is invalid HTML — the browser closes the <p>
 * early and React reports a hydration error ("<div> cannot be a
 * descendant of <p>", seen 2026-12-28 in DocumentPanel's loading state).
 *
 * The trap: lucide-animated icons render <div><svg/></div>, so every
 * AnimatedIcon / HoverAnimatedIcon / raw lucide-animated icon is a div
 * even though it looks inline. ui/skeleton is a div too. Any flex row
 * holding an icon + text must be a <div>, never a <p>.
 *
 * Also audited: the p-rendering description primitives (Base UI
 * Dialog/AlertDialog/Sheet Description, EmptyDescription,
 * FieldDescription) — their children get the same check.
 */

const BLOCK_TAGS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'dd',
  'details',
  'dialog',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'menu',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'summary',
  'table',
  'ul',
]);

const P_COMPONENTS = [
  'AlertDialogDescription',
  'DialogDescription',
  'EmptyDescription',
  'FieldDescription',
  'SheetDescription',
];

/** Imported names that render a <div> despite looking inline. */
function divRenderingImports(text: string): Set<string> {
  const names = new Set<string>();
  for (const match of text.matchAll(/import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+'([^']+)'/g)) {
    const [, list, source] = match;
    const divSource =
      source === 'lucide-animated' ||
      source!.endsWith('/AnimatedIcon') ||
      source!.endsWith('pdf/animated-icon') ||
      source!.endsWith('ui/skeleton') ||
      source!.endsWith('ImagePanelIcon') ||
      source!.endsWith('browser/icons');
    if (!divSource) continue;
    for (const raw of list!.split(',')) {
      const name = raw.trim();
      if (!name || name.startsWith('type ')) continue;
      names.add((name.includes(' as ') ? name.split(' as ').at(-1) : name)?.trim() ?? name);
    }
  }
  return names;
}

function commentRanges(text: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const match of text.matchAll(/\/\*[\s\S]*?\*\//g)) {
    ranges.push([match.index, match.index + match[0].length]);
  }
  return ranges;
}

export function findPNestingViolations(file: string, text: string): string[] {
  const divNames = divRenderingImports(text);
  const comments = commentRanges(text);
  const inComment = (index: number) => comments.some(([a, b]) => index >= a && index < b);
  const violations: string[] = [];
  for (const parent of ['p', ...P_COMPONENTS]) {
    const open = new RegExp(`<${parent}(?=[\\s>])`, 'g');
    for (const match of text.matchAll(open)) {
      if (inComment(match.index)) continue;
      const tagEnd = text.indexOf('>', match.index);
      if (tagEnd === -1 || text[tagEnd - 1] === '/') continue;
      const close = text.indexOf(`</${parent}>`, tagEnd);
      if (close === -1) continue;
      const inner = text.slice(tagEnd + 1, close);
      for (const child of inner.matchAll(/<([A-Za-z][A-Za-z0-9.]*)/g)) {
        const tag = child[1]!;
        if (BLOCK_TAGS.has(tag) || divNames.has(tag)) {
          const line = text.slice(0, match.index).split('\n').length;
          violations.push(`${file}:${line} <${parent}> contains <${tag}>`);
        }
      }
    }
  }
  return violations;
}

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : tsxFiles(full);
    return entry.name.endsWith('.tsx') ? [full] : [];
  });
}

describe('p-nesting hydration gate', () => {
  test('flags div and animated-icon children of p', () => {
    const bad = [
      `import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';`,
      `export const A = () => (<p><HoverAnimatedIcon icon={X} /> Loading</p>);`,
      `export const B = () => (<p><div>block</div></p>);`,
      `export const C = () => (<DialogDescription><div>x</div></DialogDescription>);`,
    ].join('\n');
    expect(findPNestingViolations('x.tsx', bad)).toHaveLength(3);
  });

  test('phrasing content and comments pass', () => {
    const ok = [
      `/* a <p> in a comment with <div> inside */`,
      `export const A = () => (<p><span>fine</span> <strong>text</strong></p>);`,
      `export const B = () => (<div><p>fine</p></div>);`,
    ].join('\n');
    expect(findPNestingViolations('x.tsx', ok)).toEqual([]);
  });

  test('no src tsx nests block/div content inside p', () => {
    const root = path.join(import.meta.dir, '../../../packages/client/src');
    const violations = tsxFiles(root).flatMap((file) =>
      findPNestingViolations(path.relative(root, file), readFileSync(file, 'utf8')),
    );
    expect(violations).toEqual([]);
  });
});
