import { describe, expect, test } from 'bun:test';
import { bindTextVariables } from '@dockflow/plugin-vector/functions/illustrator/bind-text-variables';
import { composeParagraph } from '@dockflow/plugin-vector/functions/illustrator/compose-paragraph';
import { defaultHyphenationOptions } from '@dockflow/plugin-vector/functions/illustrator/default-hyphenation-options';
import { defaultJustificationOptions } from '@dockflow/plugin-vector/functions/illustrator/default-justification-options';
import { defaultKeepOptions } from '@dockflow/plugin-vector/functions/illustrator/default-keep-options';
import { defaultTypeAreaOptions } from '@dockflow/plugin-vector/functions/illustrator/default-type-area-options';
import { expandTabs } from '@dockflow/plugin-vector/functions/illustrator/expand-tabs';
import { findFontNodes } from '@dockflow/plugin-vector/functions/illustrator/find-font-nodes';
import { firstBaselineOffset } from '@dockflow/plugin-vector/functions/illustrator/first-baseline-offset';
import { fitHeadlineSize } from '@dockflow/plugin-vector/functions/illustrator/fit-headline-size';
import { fontStatus } from '@dockflow/plugin-vector/functions/illustrator/font-status';
import { justificationStretch } from '@dockflow/plugin-vector/functions/illustrator/justification-stretch';
import { keepPushCount } from '@dockflow/plugin-vector/functions/illustrator/keep-push-count';
import { layoutAreaInPath } from '@dockflow/plugin-vector/functions/illustrator/layout-area-in-path';
import {
  createDocument,
  type Subpath,
  type TextNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { namedInstances } from '@dockflow/plugin-vector/functions/illustrator/named-instances';
import { nextStyleChain } from '@dockflow/plugin-vector/functions/illustrator/next-style-chain';
import { opticalMarginOffset } from '@dockflow/plugin-vector/functions/illustrator/optical-margin-offset';
import { redefineCharacterStyle } from '@dockflow/plugin-vector/functions/illustrator/redefine-character-style';
import { scanlineSpans } from '@dockflow/plugin-vector/functions/illustrator/scanline-spans';
import { selectionRange } from '@dockflow/plugin-vector/functions/illustrator/selection-range';
import { setTouchTypeChar } from '@dockflow/plugin-vector/functions/illustrator/set-touch-type-char';
import { spellcheck } from '@dockflow/plugin-vector/functions/illustrator/spellcheck';
import { threadPorts } from '@dockflow/plugin-vector/functions/illustrator/thread-ports';
import { typeAreaCells } from '@dockflow/plugin-vector/functions/illustrator/type-area-cells';
import { STYLISTIC_SETS } from '@dockflow/plugin-vector/functions/illustrator/type-system';
import { replaceFont } from '@dockflow/plugin-vector/functions/illustrator/type-system-replace-font';
import { verticalMetrics } from '@dockflow/plugin-vector/functions/illustrator/vertical-metrics';
import { wrapExclusionSpans } from '@dockflow/plugin-vector/functions/illustrator/wrap-exclusion-spans';

const measure = (t: string) => t.length * 10;
const rect = (x: number, y: number, w: number, h: number): Subpath[] => [
  {
    closed: true,
    anchors: [
      { point: { x, y } },
      { point: { x: x + w, y } },
      { point: { x: x + w, y: y + h } },
      { point: { x, y: y + h } },
    ],
  },
];
const textNode = (patch: Partial<TextNode> = {}): TextNode => ({
  kind: 'text',
  id: 't1',
  name: 'Type',
  text: 'Hello world',
  x: 0,
  y: 0,
  fontSize: 24,
  appearance: { items: [], opacity: 1 },
  visible: true,
  locked: false,
  ...patch,
});

describe('vector type system (slice 25)', () => {
  test('scanline + area-in-path layout wraps inside shape', () => {
    expect(scanlineSpans(rect(0, 0, 100, 60), 30)).toEqual([{ x0: 0, x1: 100 }]);
    const laid = layoutAreaInPath('one two three four five six', rect(0, 0, 90, 60), {
      origin: { x: 0, y: 0 },
      leading: 20,
      firstBaselineOffset: 16,
      measure,
    });
    expect(laid.lines.length).toBeGreaterThan(1);
    expect(laid.lines.every((l) => l.width <= l.available + 1)).toBe(true);
  });
  test('wrap exclusion subtracts object span, invert keeps it', () => {
    const spans = wrapExclusionSpans({ x0: 0, x1: 200 }, rect(80, 0, 40, 50), 25, 10);
    expect(spans).toEqual([
      { x0: 0, x1: 70 },
      { x0: 130, x1: 200 },
    ]);
    expect(wrapExclusionSpans({ x0: 0, x1: 200 }, rect(80, 0, 40, 50), 25, 10, true)).toEqual([
      { x0: 70, x1: 130 },
    ]);
  });
  test('type area cells rows/columns + first baseline + fit headline', () => {
    const o = { ...defaultTypeAreaOptions(), rows: 2, columns: 2, flow: 'rows-first' as const };
    const cells = typeAreaCells({ x: 0, y: 0, width: 212, height: 112 }, o);
    expect(cells).toHaveLength(4);
    expect(cells[1]!.x).toBeGreaterThan(cells[0]!.x);
    expect(firstBaselineOffset(o, 20)).toBe(16);
    expect(fitHeadlineSize('HEAD', 400, () => measure)).toBe(1000);
    expect(opticalMarginOffset('“Quote.”', 100).left).toBeGreaterThan(0);
  });
  test('paragraph composer optimum-fit beats greedy slack, hyphenates', () => {
    const lines = composeParagraph('aaaa bbbb cccc dddd eeee', measure, 95);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => l.width <= 95)).toBe(true);
    const hyph = composeParagraph('hyphenation matters here', measure, 80, {
      hyphenation: { ...defaultHyphenationOptions(), wordsLongerThan: 5 },
    });
    expect(hyph.some((l) => l.hyphenated)).toBe(true);
  });
  test('justification + keep options', () => {
    const j = justificationStretch(90, 100, 4, defaultJustificationOptions());
    expect(j.wordSpacingPercent).toBeGreaterThan(100);
    expect(keepPushCount(10, 9, defaultKeepOptions(), false)).toBe(1); // widow
    expect(keepPushCount(10, 10, defaultKeepOptions(), true)).toBe(0);
  });
  test('tabs expand to stops with leaders', () => {
    const out = expandTabs('Item\t12', [{ position: 100, align: 'right', leader: '.' }], measure);
    expect(out[1]!.x).toBe(80);
    expect(out[1]!.leader).toBe('.');
  });
  test('touch type + selection ranges', () => {
    const node = setTouchTypeChar(textNode(), 2, { rotation: 15, scaleX: 120 });
    expect(node.touchType?.[0]).toMatchObject({ index: 2, rotation: 15, scaleX: 120 });
    expect(selectionRange('hello world\nnext para', 8, 'word')).toEqual({ start: 6, end: 11 });
    expect(selectionRange('hello world\nnext para', 8, 'paragraph')).toEqual({ start: 0, end: 11 });
    expect(selectionRange('abc', 1, 'story')).toEqual({ start: 0, end: 3 });
  });
  test('spellcheck + user dictionary + font status/substitution', () => {
    const issues = spellcheck('the quik brown', 'en');
    expect(issues.map((i) => i.word)).toContain('quik');
    expect(spellcheck('the quik', 'en', ['quik'])).toHaveLength(0);
    const status = fontStatus(['Missing Font', 'Noto Color Emoji'], ['Noto Sans']);
    expect(status[0]!.installed).toBe(false);
    expect(status[0]!.substitute).toBe('Noto Sans');
    expect(status[1]!.colourFont).toBe(true);
    expect(status[1]!.emoji).toBe(true);
  });
  test('find/replace font, redefine style, next style, variables, ports', () => {
    const doc = createDocument();
    doc.nodes = [
      textNode({
        mode: 'area',
        threadNextId: 't2',
        character: { fontFamily: 'Old', fontSize: 30 },
      }),
      textNode({ id: 't2', mode: 'area' }),
    ];
    doc.characterStyles = [{ id: 'cs1', name: 'Head', attrs: { fontSize: 12 } }];
    doc.paragraphStyles = [
      { id: 'p1', name: 'H', attrs: {}, nextStyleId: 'p2' },
      { id: 'p2', name: 'Body', attrs: {}, nextStyleId: 'p2' },
    ];
    expect(findFontNodes(doc, 'Old')).toEqual(['t1']);
    expect(replaceFont(doc, 'Old', 'New').nodes[0]).toMatchObject({
      character: { fontFamily: 'New' },
    });
    const redefined = redefineCharacterStyle(doc, 'cs1', 't1');
    expect(redefined.characterStyles[0]!.attrs.fontSize).toBe(30);
    expect(nextStyleChain(doc, 'p1', 3)).toEqual(['p1', 'p2']);
    expect(bindTextVariables('Hi {{name}} {{missing}}', { name: 'Alex' })).toEqual({
      text: 'Hi Alex {{missing}}',
      missing: ['missing'],
    });
    expect(threadPorts(doc)).toEqual([
      { nodeId: 't1', inPort: 'empty', outPort: 'threaded' },
      { nodeId: 't2', inPort: 'threaded', outPort: 'empty' },
    ]);
  });
  test('stylistic sets, named instances, CJK vertical metrics', () => {
    expect(STYLISTIC_SETS).toHaveLength(20);
    expect(STYLISTIC_SETS[19]!.tag).toBe('ss20');
    const instances = namedInstances({ wght: { min: 100, default: 400, max: 900 } });
    expect(instances.map((i) => i.name)).toContain('Bold');
    const vm = verticalMetrics('漢a。');
    expect(vm[0]).toMatchObject({ advanceEm: 1, rotated: false });
    expect(vm[1]!.rotated).toBe(true);
    expect(vm[2]!.kinsoku).toBe('start-prohibited');
  });
});
