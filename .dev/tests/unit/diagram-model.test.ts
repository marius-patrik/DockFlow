import { describe, expect, test } from 'bun:test';
import {
  defaultNodeSize,
  detectDiagramType,
  emptyModel,
  generateMermaid,
  newNodeId,
  parseMermaid,
} from '@dockflow/plugin-diagram/functions/diagram-model';

function flowchart(code: string) {
  const result = parseMermaid(code);
  if (result.kind !== 'flowchart') throw new Error(`expected flowchart, got ${result.kind}`);
  return result;
}

describe('detectDiagramType', () => {
  test('skips comments/frontmatter, reads first word', () => {
    expect(detectDiagramType('%% hi\nflowchart TD')).toBe('flowchart');
    expect(detectDiagramType('sequenceDiagram\nA->>B: hi')).toBe('sequenceDiagram');
    expect(detectDiagramType('')).toBe('');
  });
});

describe('parseMermaid', () => {
  test('nodes, shapes, labelled edges, direction', () => {
    const { model, warnings } = flowchart(
      ['flowchart LR', 'A[Start] -->|go| B{Decision?}', 'B --> C((End))', 'B -.-> D[(DB)]'].join(
        '\n',
      ),
    );
    expect(warnings).toEqual([]);
    expect(model.direction).toBe('LR');
    expect(model.nodes.map((n) => [n.id, n.shape])).toEqual([
      ['A', 'rect'],
      ['B', 'diamond'],
      ['C', 'circle'],
      ['D', 'database'],
    ]);
    expect(model.edges).toHaveLength(3);
    expect(model.edges[0]).toMatchObject({ source: 'A', target: 'B', label: 'go' });
    expect(model.edges[2]!.line).toBe('dashed');
  });

  test('chains and & groups fan out', () => {
    const { model } = flowchart('flowchart TD\nA & B --> C --> D');
    expect(model.edges.map((e) => `${e.source}->${e.target}`)).toEqual(['A->C', 'B->C', 'C->D']);
  });

  test('subgraphs parent their nodes', () => {
    const { model } = flowchart(
      ['flowchart TD', 'subgraph G[Group]', 'A[Inside]', 'end', 'A --> B'].join('\n'),
    );
    const group = model.nodes.find((n) => n.id === 'G');
    const inside = model.nodes.find((n) => n.id === 'A');
    expect(group?.shape).toBe('group');
    expect(inside?.parentId).toBe('G');
  });

  test('unparsed lines are preserved verbatim with warnings, never dropped', () => {
    const { model, warnings } = flowchart(
      ['flowchart TD', 'A --> B', 'click A "https://example.com"'].join('\n'),
    );
    expect(warnings).toHaveLength(1);
    expect(model.extraLines.join('\n')).toContain('click A');
    expect(generateMermaid(model)).toContain('click A');
  });

  test('non-flowchart types stay other; empty code is a blank canvas', () => {
    expect(parseMermaid('sequenceDiagram\nA->>B: hi')).toEqual({
      kind: 'other',
      diagramType: 'sequenceDiagram',
    });
    const blank = flowchart('%% just a comment');
    expect(blank.model.nodes).toEqual([]);
  });

  test('style and classDef apply to nodes', () => {
    const { model } = flowchart(
      [
        'flowchart TD',
        'classDef hot fill:#f00,stroke:#900',
        'A[Node]:::hot',
        'style A color:#fff',
      ].join('\n'),
    );
    expect(model.nodes[0]).toMatchObject({ fill: '#f00', stroke: '#900', textColor: '#fff' });
  });
});

describe('generateMermaid round-trip', () => {
  test('parse -> generate -> parse keeps nodes/edges/labels', () => {
    const code = ['flowchart LR', 'A[Start] -->|go| B{Ok?}', 'B --> C[Done]'].join('\n');
    const first = flowchart(code).model;
    const regenerated = generateMermaid(first);
    expect(regenerated).toContain('flowchart LR');
    const second = flowchart(regenerated).model;
    expect(second.nodes.map((n) => [n.id, n.label, n.shape])).toEqual(
      first.nodes.map((n) => [n.id, n.label, n.shape]),
    );
    expect(second.edges.map((e) => [e.source, e.target, e.label])).toEqual(
      first.edges.map((e) => [e.source, e.target, e.label]),
    );
  });

  test('positions survive via the visual metadata comment', () => {
    const model = emptyModel('TD');
    model.nodes.push({
      id: 'A',
      label: 'Placed',
      shape: 'rect',
      x: 123,
      y: 456,
      width: 180,
      height: 60,
    });
    const reparsed = flowchart(generateMermaid(model)).model;
    expect(reparsed.nodes[0]).toMatchObject({ x: 123, y: 456, width: 180, height: 60 });
  });

  test('labels with quotes/pipes are escaped, not broken', () => {
    const model = emptyModel();
    model.nodes.push({
      id: 'A',
      label: 'say "hi" | now',
      shape: 'rect',
      x: 0,
      y: 0,
      width: 140,
      height: 52,
    });
    const code = generateMermaid(model);
    expect(code).toContain('say #quot;hi#quot; #124; now');
    expect(flowchart(code).model.nodes).toHaveLength(1);
  });
});

describe('helpers', () => {
  test('defaultNodeSize by shape and label', () => {
    expect(defaultNodeSize('group', 'G')).toEqual({ width: 360, height: 240 });
    expect(defaultNodeSize('circle', 'C')).toEqual({ width: 110, height: 110 });
    expect(defaultNodeSize('rect', 'x'.repeat(100)).width).toBe(280);
  });

  test('newNodeId avoids collisions', () => {
    const existing = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const id = newNodeId(existing);
      expect(existing.has(id)).toBe(false);
      existing.add(id);
    }
  });
});
