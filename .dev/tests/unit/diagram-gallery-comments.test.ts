import { describe, expect, test } from 'bun:test';
import {
  applyDiagramStylePreset,
  DIAGRAM_STYLE_PRESETS,
  type DiagramComment,
  generateMermaid,
  parseDiagramComments,
  parseMermaid,
  removeDiagramComment,
  templatePreviewGeometry,
  upsertDiagramComment,
  VISUAL_TEMPLATES,
  type VisualModel,
} from '@dockflow/plugin-diagram/functions/diagram-model';

const flowchart = VISUAL_TEMPLATES.find((template) => template.name === 'Flowchart')!.model;
const grouped = VISUAL_TEMPLATES.find((template) => template.name === 'Process with groups')!.model;

function roundTrip(model: VisualModel): VisualModel {
  const parsed = parseMermaid(generateMermaid(model));
  if (parsed.kind !== 'flowchart') throw new Error(`expected flowchart, got ${parsed.kind}`);
  return parsed.model;
}

describe('diagram style presets', () => {
  test('every preset applies to nodes, groups and edges and survives code round-trip', () => {
    for (const preset of DIAGRAM_STYLE_PRESETS) {
      const styled = applyDiagramStylePreset(grouped, preset.id);
      const group = styled.nodes.find((node) => node.shape === 'group')!;
      const plain = styled.nodes.find((node) => node.shape !== 'group')!;
      expect(group.fill).toBe(preset.groupFill);
      expect(plain.fill).toBe(preset.nodeFill);
      expect(plain.stroke).toBe(preset.nodeStroke);
      expect(plain.textColor).toBe(preset.textColor);
      expect(styled.edges[0]!.stroke).toBe(preset.edgeStroke);
      if (preset.routing) expect(styled.edges[0]!.routing).toBe(preset.routing);
      const restored = roundTrip(styled);
      expect(restored.nodes.find((node) => node.id === plain.id)?.fill).toBe(preset.nodeFill);
    }
  });

  test('theme preset clears colours and an unknown preset falls back to theme', () => {
    const ocean = applyDiagramStylePreset(flowchart, 'ocean');
    expect(ocean.nodes[0]!.fill).toBe('#0e3a53');
    for (const id of ['theme', 'no-such-preset']) {
      const cleared = applyDiagramStylePreset(ocean, id);
      expect(cleared.nodes.every((node) => node.fill === undefined)).toBe(true);
      expect(cleared.edges.every((edge) => edge.stroke === undefined)).toBe(true);
    }
  });
});

describe('diagram comments', () => {
  const comment: DiagramComment = {
    id: 'c1',
    nodeId: 'decision',
    author: 'Alex',
    text: 'Check the "No" path | twice',
    createdAt: '2026-12-29T06:00:00.000Z',
    resolved: false,
  };

  test('comments persist inside the Mermaid code and parse back', () => {
    const withComment = upsertDiagramComment(flowchart, comment);
    expect(generateMermaid(withComment)).toContain('%% dockflow:comment ');
    expect(parseDiagramComments(roundTrip(withComment))).toEqual([comment]);
  });

  test('resolve replaces by id and remove deletes only that comment', () => {
    const second = { ...comment, id: 'c2', nodeId: null, text: 'Whole diagram' };
    const both = upsertDiagramComment(upsertDiagramComment(flowchart, comment), second);
    const resolved = upsertDiagramComment(both, { ...comment, resolved: true });
    expect(parseDiagramComments(resolved)).toEqual([{ ...comment, resolved: true }, second]);
    expect(parseDiagramComments(removeDiagramComment(resolved, 'c1'))).toEqual([second]);
  });

  test('malformed comment lines are preserved, never dropped by a write', () => {
    const model: VisualModel = {
      ...flowchart,
      extraLines: ['%% dockflow:comment {not json', '%% a human note'],
    };
    const next = upsertDiagramComment(model, comment);
    expect(next.extraLines).toContain('%% dockflow:comment {not json');
    expect(next.extraLines).toContain('%% a human note');
    expect(parseDiagramComments(next)).toEqual([comment]);
  });
});

describe('template preview geometry', () => {
  test('group children preview at absolute positions inside the viewBox', () => {
    const geometry = templatePreviewGeometry(grouped);
    const request = geometry.nodes.find((node) => node.id === 'request')!;
    const intake = geometry.nodes.find((node) => node.id === 'intake')!;
    expect(request.x).toBe(intake.x + 70);
    expect(request.y).toBe(intake.y + 90);
    const [minX, minY, width, height] = geometry.viewBox.split(' ').map(Number);
    for (const node of geometry.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(minX!);
      expect(node.y).toBeGreaterThanOrEqual(minY!);
      expect(node.x + node.width).toBeLessThanOrEqual(minX! + width!);
      expect(node.y + node.height).toBeLessThanOrEqual(minY! + height!);
    }
    expect(geometry.edges).toHaveLength(grouped.edges.length);
  });

  test('blank template previews as an empty framed canvas', () => {
    const blank = VISUAL_TEMPLATES[0]!.model;
    expect(templatePreviewGeometry(blank)).toEqual({
      viewBox: '0 0 100 60',
      nodes: [],
      edges: [],
    });
  });
});
