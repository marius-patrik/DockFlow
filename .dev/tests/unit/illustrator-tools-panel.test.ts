import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  resolveVectorToolsPanel,
  VECTOR_BASIC_TOOL_IDS,
} from '../../../plugins/vector/functions/illustrator/resolve-vector-tools-panel';
const TOOLS = [
  { id: 'select', label: 'Selection' },
  { id: 'direct', label: 'Direct Selection' },
  { id: 'magic-wand', label: 'Magic Wand' },
  { id: 'pen', label: 'Pen' },
  { id: 'mesh', label: 'Mesh' },
  { id: 'text', label: 'Type' },
  { id: 'artboard', label: 'Artboard' },
];

const ids = (tools: { id: string }[]): string[] => tools.map((tool) => tool.id);

describe('vector tools panel engine (§23)', () => {
  test('stock defaults preserve the current rail: advanced, one column, all tools', () => {
    const panel = resolveVectorToolsPanel({ tools: TOOLS });
    expect(panel.source).toBe('advanced');
    expect(panel.columns).toBe(1);
    expect(ids(panel.tools)).toEqual(ids(TOOLS));
    expect(panel.rows).toHaveLength(TOOLS.length);
    expect(panel.hiddenToolIds).toEqual([]);
    expect(panel.activeForcedVisible).toBe(false);
  });

  test('junk mode/columns fall back to stock instead of hiding tools', () => {
    const panel = resolveVectorToolsPanel({ tools: TOOLS, mode: 'compact', columns: 3 });
    expect(panel.source).toBe('advanced');
    expect(panel.columns).toBe(1);
    expect(ids(panel.tools)).toEqual(ids(TOOLS));
  });

  test('basic mode shows only the core set, in rail order, rest hidden', () => {
    const panel = resolveVectorToolsPanel({ tools: TOOLS, mode: 'basic' });
    expect(panel.source).toBe('basic');
    expect(ids(panel.tools)).toEqual(['select', 'direct', 'pen', 'text', 'artboard']);
    expect(panel.hiddenToolIds).toEqual(['magic-wand', 'mesh']);
    for (const id of ids(panel.tools)) expect(VECTOR_BASIC_TOOL_IDS).toContain(id);
  });

  test('two columns chunk visible tools into rows, last row may be short', () => {
    const panel = resolveVectorToolsPanel({ tools: TOOLS, mode: 'basic', columns: 2 });
    expect(panel.columns).toBe(2);
    expect(panel.rows.map(ids)).toEqual([['select', 'direct'], ['pen', 'text'], ['artboard']]);
  });

  test('custom toolbar wins over mode and keeps its own order', () => {
    const panel = resolveVectorToolsPanel({
      tools: TOOLS,
      mode: 'basic',
      customToolbar: ['mesh', 'select'],
    });
    expect(panel.source).toBe('custom');
    expect(ids(panel.tools)).toEqual(['mesh', 'select']);
    expect(panel.hiddenToolIds).toEqual(['direct', 'magic-wand', 'pen', 'text', 'artboard']);
  });

  test('unknown and duplicate custom ids are dropped and reported once', () => {
    const panel = resolveVectorToolsPanel({
      tools: TOOLS,
      customToolbar: ['pen', 'no-such-tool', 'pen', 42, 'no-such-tool'],
    });
    expect(ids(panel.tools)).toEqual(['pen']);
    expect(panel.droppedCustomIds).toEqual(['no-such-tool', 'pen']);
  });

  test('custom list with no surviving ids falls back to the mode set', () => {
    const panel = resolveVectorToolsPanel({
      tools: TOOLS,
      mode: 'basic',
      customToolbar: ['no-such-tool'],
    });
    expect(panel.source).toBe('basic');
    expect(ids(panel.tools)).toEqual(['select', 'direct', 'pen', 'text', 'artboard']);
    expect(panel.droppedCustomIds).toEqual(['no-such-tool']);
  });

  test('active tool is forced visible in basic/custom, flagged, appended last', () => {
    const basic = resolveVectorToolsPanel({ tools: TOOLS, mode: 'basic', activeToolId: 'mesh' });
    expect(ids(basic.tools)).toEqual(['select', 'direct', 'pen', 'text', 'artboard', 'mesh']);
    expect(basic.activeForcedVisible).toBe(true);
    expect(basic.hiddenToolIds).toEqual(['magic-wand']);

    const custom = resolveVectorToolsPanel({
      tools: TOOLS,
      customToolbar: ['pen'],
      activeToolId: 'pen',
    });
    expect(ids(custom.tools)).toEqual(['pen']);
    expect(custom.activeForcedVisible).toBe(false);
  });

  test('duplicate input ids render once; empty input stays empty', () => {
    const panel = resolveVectorToolsPanel({
      tools: [...TOOLS, { id: 'pen', label: 'Pen again' }],
      columns: 2,
    });
    expect(ids(panel.tools)).toEqual(ids(TOOLS));
    expect(panel.tools.find((tool) => tool.id === 'pen')?.label).toBe('Pen');

    const empty = resolveVectorToolsPanel({ tools: [], mode: 'basic', columns: 2 });
    expect(empty.tools).toEqual([]);
    expect(empty.rows).toEqual([]);
    expect(empty.hiddenToolIds).toEqual([]);
  });
});
