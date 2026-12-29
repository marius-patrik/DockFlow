import { describe, expect, test } from 'bun:test';
import {
  applyDiagramCommentChange,
  applyDiagramStylePreset,
  diagramTemplatePreview,
  generateMermaid,
  parseMermaid,
  VISUAL_TEMPLATES,
  type VisualModel,
} from '../../src/lib/diagram-model';

function flowchart(code: string): VisualModel {
  const result = parseMermaid(code);
  if (result.kind !== 'flowchart') throw new Error(`expected flowchart, got ${result.kind}`);
  return result.model;
}

const base: VisualModel = {
  direction: 'TD',
  extraLines: [],
  nodes: [
    { id: 'A', label: 'Start', shape: 'stadium', x: 0, y: 0, width: 140, height: 52 },
    { id: 'B', label: 'Works?', shape: 'diamond', x: 0, y: 120, width: 140, height: 80 },
    { id: 'G', label: 'Group', shape: 'group', x: 300, y: 0, width: 300, height: 300 },
    {
      id: 'C',
      label: 'Inside',
      shape: 'rect',
      x: 40,
      y: 60,
      width: 140,
      height: 52,
      parentId: 'G',
    },
  ],
  edges: [{ id: 'e0', source: 'A', target: 'B', line: 'solid', arrow: 'arrow', routing: 'bezier' }],
};

describe('diagram comments', () => {
  test('add, resolve, delete through the model', () => {
    const added = applyDiagramCommentChange(base, {
      kind: 'add',
      comment: {
        id: 'c1',
        text: '  Check this branch  ',
        nodeId: 'B',
        createdAt: '2026-12-29T06:00:00.000Z',
      },
    });
    expect(added.comments).toEqual([
      { id: 'c1', text: 'Check this branch', nodeId: 'B', createdAt: '2026-12-29T06:00:00.000Z' },
    ]);
    const resolved = applyDiagramCommentChange(added, {
      kind: 'set-resolved',
      id: 'c1',
      resolved: true,
    });
    expect(resolved.comments?.[0]?.resolved).toBe(true);
    const reopened = applyDiagramCommentChange(resolved, {
      kind: 'set-resolved',
      id: 'c1',
      resolved: false,
    });
    expect(reopened.comments?.[0]?.resolved).toBeUndefined();
    const deleted = applyDiagramCommentChange(reopened, { kind: 'delete', id: 'c1' });
    expect(deleted.comments).toBeUndefined();
  });

  test('blank comment text is refused, model unchanged', () => {
    const result = applyDiagramCommentChange(base, {
      kind: 'add',
      comment: { id: 'c2', text: '   ', createdAt: '2026-12-29T06:00:00.000Z' },
    });
    expect(result).toBe(base);
  });

  test('comments round-trip through generated Mermaid code', () => {
    const withComment = applyDiagramCommentChange(base, {
      kind: 'add',
      comment: {
        id: 'c1',
        text: 'Ship after review',
        nodeId: 'B',
        createdAt: '2026-12-29T06:00:00.000Z',
        resolved: true,
      },
    });
    const reparsed = flowchart(generateMermaid(withComment));
    expect(reparsed.comments).toEqual(withComment.comments);
    expect(reparsed.nodes.map((node) => node.id)).toEqual(['A', 'B', 'G', 'C']);
  });

  test('junk comment entries in metadata are dropped, valid ones kept', () => {
    const code = [
      'flowchart TD',
      '    A["Start"]',
      '%% dockflow:visual {"v":1,"c":[{"id":"ok","text":"Keep me","createdAt":"2026-12-29T06:00:00.000Z"},{"id":7,"text":"bad id"},{"text":"no id"},null,{"id":"blank","text":"  "}]}',
    ].join('\n');
    expect(flowchart(code).comments).toEqual([
      {
        id: 'ok',
        text: 'Keep me',
        nodeId: undefined,
        createdAt: '2026-12-29T06:00:00.000Z',
        resolved: undefined,
      },
    ]);
  });
});

describe('diagram style presets', () => {
  test('preset recolours nodes, groups and edges, keeps structure', () => {
    const styled = applyDiagramStylePreset(base, 'ocean');
    expect(styled.nodes.find((node) => node.id === 'A')).toMatchObject({
      fill: '#dbeafe',
      stroke: '#2563eb',
      textColor: '#1e3a8a',
      label: 'Start',
      x: 0,
    });
    expect(styled.nodes.find((node) => node.id === 'G')).toMatchObject({ fill: '#eff6ff' });
    expect(styled.edges[0]?.stroke).toBe('#2563eb');
    const reparsed = flowchart(generateMermaid(styled));
    expect(reparsed.nodes.find((node) => node.id === 'A')?.fill).toBe('#dbeafe');
  });

  test('default preset clears styling; unknown preset is a no-op', () => {
    const styled = applyDiagramStylePreset(base, 'forest');
    const cleared = applyDiagramStylePreset(styled, 'default');
    expect(cleared.nodes.every((node) => node.fill === undefined)).toBe(true);
    expect(cleared.edges[0]?.stroke).toBeUndefined();
    expect(applyDiagramStylePreset(base, 'no-such-preset')).toBe(base);
  });
});

describe('template gallery previews', () => {
  test('preview folds group offsets and connects centres', () => {
    const preview = diagramTemplatePreview(base);
    const inside = preview.shapes.find((shape) => shape.id === 'C');
    expect(inside).toMatchObject({ x: 340, y: 60, kind: 'rect', group: false });
    expect(preview.shapes.find((shape) => shape.id === 'B')?.kind).toBe('diamond');
    expect(preview.shapes.find((shape) => shape.id === 'G')?.group).toBe(true);
    expect(preview.lines).toEqual([{ x1: 70, y1: 26, x2: 70, y2: 160 }]);
    expect(preview.viewBox).toBe('-24 -24 648 348');
  });

  test('every shipped template previews with one shape per node', () => {
    for (const template of VISUAL_TEMPLATES) {
      const preview = diagramTemplatePreview(template.model);
      expect(preview.shapes).toHaveLength(template.model.nodes.length);
      expect(preview.lines).toHaveLength(template.model.edges.length);
    }
  });
});
