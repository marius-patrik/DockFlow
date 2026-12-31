import { describe, expect, test } from 'bun:test';
import {
  applyStatusBarMutations,
  layoutExtensionStatusBar,
  normalizeExtensionStatusBarItems,
  parseStatusBarText,
  planExtensionStatusBarSurface,
} from '@/lib/vscode-extension-statusbar';

const item = (over: Record<string, unknown> = {}) => ({
  extensionId: 'ms-vscode.vscode-typescript-next',
  id: 'tsVersion',
  text: '$(symbol-misc) TS 5.9',
  alignment: 'right',
  priority: 100,
  ...over,
});

describe('parseStatusBarText', () => {
  test('splits icons, modifiers and literal text', () => {
    const { segments, issues } = parseStatusBarText('$(sync~spin) Syncing $(check) done');
    expect(issues).toEqual([]);
    expect(segments).toEqual([
      { kind: 'icon', value: 'sync', modifier: 'spin' },
      { kind: 'text', value: ' Syncing ' },
      { kind: 'icon', value: 'check' },
      { kind: 'text', value: ' done' },
    ]);
  });

  test('unclosed and malformed icon references are named refusals', () => {
    expect(parseStatusBarText('$(sync').issues.map((i) => i.code)).toEqual([
      'invalid-icon-reference',
    ]);
    expect(parseStatusBarText('$(Not An Icon)').issues.map((i) => i.code)).toEqual([
      'invalid-icon-reference',
    ]);
    expect(parseStatusBarText('$()').issues).toHaveLength(1);
  });
});

describe('normalizeExtensionStatusBarItems', () => {
  test('accepts VS Code numeric alignment and ThemeColor object form', () => {
    const { items, issues } = normalizeExtensionStatusBarItems([
      item({ alignment: 1, backgroundColor: { id: 'statusBarItem.errorBackground' } }),
    ]);
    expect(issues).toEqual([]);
    expect(items[0]?.alignment).toBe('left');
    expect(items[0]?.backgroundColor).toBe('statusBarItem.errorBackground');
    expect(items[0]?.key).toBe('ms-vscode.vscode-typescript-next.tsVersion');
    expect(items[0]?.plainText).toBe('TS 5.9');
  });

  test('malformed payloads are excluded with named issues, never coerced', () => {
    const { items, issues } = normalizeExtensionStatusBarItems([
      item({ extensionId: 'no-publisher-dot' }),
      item({ id: 'bad id!' }),
      item({ alignment: 'middle' }),
      item({ priority: Number.NaN }),
      item({ command: { title: 'no id' } }),
      item({ color: 'reddish' }),
      item({ accessibilityInformation: { role: 'button' } }),
      'not an object',
    ]);
    expect(items).toEqual([]);
    expect(issues.map((i) => i.code)).toEqual([
      'invalid-extension-id',
      'invalid-item-id',
      'invalid-alignment',
      'invalid-priority',
      'invalid-command',
      'invalid-colour',
      'invalid-accessibility',
      'invalid-item',
    ]);
  });

  test('duplicate key per extension refused; same id across extensions kept', () => {
    const { items, issues } = normalizeExtensionStatusBarItems([
      item(),
      item(),
      item({ extensionId: 'dbaeumer.vscode-eslint' }),
    ]);
    expect(items).toHaveLength(2);
    expect(issues.map((i) => i.code)).toEqual(['duplicate-item-id']);
  });
});

describe('layoutExtensionStatusBar', () => {
  const raw = [
    item({ id: 'low', alignment: 'left', priority: 10, text: 'low' }),
    item({ id: 'high', alignment: 'left', priority: 90, text: 'high' }),
    item({ id: 'mid', alignment: 'left', priority: 50, text: 'mid' }),
    item({ id: 'righty', alignment: 'right', priority: 5, text: 'R' }),
    item({ id: 'ghost', alignment: 'left', priority: 999, text: 'ghost', visible: false }),
  ];

  test('higher priority further left, hidden items never laid out', () => {
    const { items } = normalizeExtensionStatusBarItems(raw);
    const layout = layoutExtensionStatusBar(items);
    expect(layout.left.map((row) => row.id)).toEqual(['high', 'mid', 'low']);
    expect(layout.right.map((row) => row.id)).toEqual(['righty']);
    expect(layout.hidden).toEqual(['ms-vscode.vscode-typescript-next.ghost']);
    expect(layout.overflow).toEqual([]);
  });

  test('ties break deterministically by extension then id', () => {
    const { items } = normalizeExtensionStatusBarItems([
      item({ extensionId: 'zzz.ext', id: 'a', priority: 1 }),
      item({ extensionId: 'aaa.ext', id: 'z', priority: 1 }),
      item({ extensionId: 'aaa.ext', id: 'b', priority: 1 }),
    ]);
    expect(layoutExtensionStatusBar(items).right.map((row) => row.key)).toEqual([
      'aaa.ext.b',
      'aaa.ext.z',
      'zzz.ext.a',
    ]);
  });

  test('width budget drops lowest priority first and names the overflow', () => {
    const { items } = normalizeExtensionStatusBarItems(raw);
    // widths: high 6, mid 5, low 5, righty 3 = 19; budget 11 keeps high+mid.
    const layout = layoutExtensionStatusBar(items, { maxWidthChars: 11 });
    expect(layout.left.map((row) => row.id)).toEqual(['high', 'mid']);
    expect(layout.right).toEqual([]);
    expect(layout.overflow.map((row) => row.id)).toEqual(['righty', 'low']);
  });

  test('hover, aria label and click resolve with fallbacks', () => {
    const { items } = normalizeExtensionStatusBarItems([
      item({
        name: 'TypeScript',
        command: { id: 'typescript.selectVersion', title: 'Select Version', arguments: [1] },
      }),
      item({
        id: 'labelled',
        tooltip: 'Custom tip',
        accessibilityInformation: { label: 'Screen reader label', role: 'button' },
      }),
    ]);
    const rows = layoutExtensionStatusBar(items).right;
    const first = rows.find((row) => row.id === 'tsVersion');
    const second = rows.find((row) => row.id === 'labelled');
    expect(first?.hover).toBe('TypeScript: TS 5.9');
    expect(first?.ariaLabel).toBe('TypeScript: TS 5.9');
    expect(first?.clickCommandId).toBe('typescript.selectVersion');
    expect(first?.command?.argumentCount).toBe(1);
    expect(second?.hover).toBe('Custom tip');
    expect(second?.ariaLabel).toBe('Screen reader label');
    expect(second?.clickCommandId).toBeNull();
  });
});

describe('applyStatusBarMutations', () => {
  test('show/hide/setText/setCommand apply; dispose is terminal', () => {
    const { items } = normalizeExtensionStatusBarItems([item({ visible: false })]);
    const key = 'ms-vscode.vscode-typescript-next.tsVersion';
    const shown = applyStatusBarMutations(items, [
      { type: 'show', key },
      { type: 'setText', key, text: '$(check) TS 6.0' },
      { type: 'setCommand', key, command: 'typescript.restart' },
    ]);
    expect(shown.issues).toEqual([]);
    expect(shown.items[0]?.visible).toBe(true);
    expect(shown.items[0]?.plainText).toBe('TS 6.0');
    expect(shown.items[0]?.command?.id).toBe('typescript.restart');
    // input untouched
    expect(items[0]?.visible).toBe(false);

    const disposed = applyStatusBarMutations(shown.items, [
      { type: 'dispose', key },
      { type: 'show', key },
      { type: 'hide', key: 'other.ext.nope' },
    ]);
    expect(disposed.items).toEqual([]);
    expect(disposed.issues.map((i) => i.code)).toEqual(['disposed-item', 'unknown-item']);
  });

  test('malformed setText/setCommand refuse and keep the old value', () => {
    const { items } = normalizeExtensionStatusBarItems([item()]);
    const key = 'ms-vscode.vscode-typescript-next.tsVersion';
    const result = applyStatusBarMutations(items, [
      { type: 'setText', key, text: '$(broken' },
      { type: 'setCommand', key, command: { nope: true } },
    ]);
    expect(result.issues.map((i) => i.code)).toEqual(['invalid-icon-reference', 'invalid-command']);
    expect(result.items[0]?.text).toBe('$(symbol-misc) TS 5.9');
    expect(result.items[0]?.command).toBeNull();
  });
});

describe('planExtensionStatusBarSurface', () => {
  test('end to end: normalise, mutate, lay out, collect issues', () => {
    const surface = planExtensionStatusBarSurface({
      items: [item(), item({ id: 'bad', alignment: 'up' })],
      mutations: [{ type: 'hide', key: 'ms-vscode.vscode-typescript-next.tsVersion' }],
    });
    expect(surface.layout.right).toEqual([]);
    expect(surface.layout.hidden).toEqual(['ms-vscode.vscode-typescript-next.tsVersion']);
    expect(surface.issues.map((i) => i.code)).toEqual(['invalid-alignment']);
  });
});
