import type { DiagramEdge, DiagramNode, ShapeKind, VisualModel } from './types';
import { METADATA_PREFIX, type VisualMetadata } from './visual-metadata';

const SHAPE_SYNTAX: Record<ShapeKind, [string, string]> = {
  rect: ['[', ']'],
  rounded: ['(', ')'],
  stadium: ['([', '])'],
  subroutine: ['[[', ']]'],
  database: ['[(', ')]'],
  circle: ['((', '))'],
  diamond: ['{', '}'],
  hexagon: ['{{', '}}'],
  parallelogram: ['[/', '/]'],
  'parallelogram-alt': ['[\\', '\\]'],
  trapezoid: ['[/', '\\]'],
  'trapezoid-alt': ['[\\', '/]'],
  asymmetric: ['>', ']'],
  // No classic Mermaid syntax: stadium / flag stand in, exact shape is kept
  // in the metadata comment and restored on parse.
  actor: ['([', '])'],
  note: ['>', ']'],
  group: ['[', ']'],
};

function escapeLabel(label: string): string {
  return label.replace(/"/g, '#quot;').replace(/\|/g, '#124;').replace(/\n/g, '<br/>');
}

function nodeDeclaration(node: DiagramNode): string {
  const [open, close] = SHAPE_SYNTAX[node.shape];
  return `${node.id}${open}"${escapeLabel(node.label)}"${close}`;
}

function edgeOperator(edge: DiagramEdge): string {
  const head =
    edge.arrow === 'arrow' || edge.arrow === 'both'
      ? '>'
      : edge.arrow === 'circle'
        ? 'o'
        : edge.arrow === 'cross'
          ? 'x'
          : '';
  const tail = edge.arrow === 'both' ? '<' : '';
  // Dotted and dashed share Mermaid's `-.->` / `-.-`; distinction is metadata.
  if (edge.line !== 'solid') return `${tail}-.-${head}`;
  const thick = edge.strokeWidth !== undefined && edge.strokeWidth >= 3;
  if (head === '' && tail === '') return thick ? '===' : '---';
  return `${tail}${thick ? '==' : '--'}${head}`;
}

function styleProps(props: Array<[string, string | undefined]>): string {
  return props
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${key}:${value}`)
    .join(',');
}

export function generateMermaid(model: VisualModel): string {
  // Frontmatter and %%{init}%% directives are only honoured at the top.
  const headerExtras: string[] = [];
  const bodyExtras: string[] = [];
  let inFrontmatter = false;
  for (const extra of model.extraLines) {
    const trimmed = extra.trim();
    if (trimmed === '---') {
      inFrontmatter = !inFrontmatter;
      headerExtras.push(extra);
    } else if (inFrontmatter || trimmed.startsWith('%%{')) {
      headerExtras.push(extra);
    } else {
      bodyExtras.push(extra);
    }
  }
  const lines: string[] = [...headerExtras, `flowchart ${model.direction}`];
  const byId = new Map(model.nodes.map((node) => [node.id, node]));
  const childrenOf = new Map<string | null, DiagramNode[]>();
  for (const node of model.nodes) {
    const parent =
      node.parentId && byId.get(node.parentId)?.shape === 'group' ? node.parentId : null;
    const list = childrenOf.get(parent) ?? [];
    list.push(node);
    childrenOf.set(parent, list);
  }

  const emitChildren = (parentId: string | null, depth: number) => {
    const indent = '    '.repeat(depth);
    for (const node of childrenOf.get(parentId) ?? []) {
      if (node.shape === 'group') {
        lines.push(`${indent}subgraph ${node.id}["${escapeLabel(node.label)}"]`);
        emitChildren(node.id, depth + 1);
        lines.push(`${indent}end`);
      } else {
        lines.push(`${indent}${nodeDeclaration(node)}`);
      }
    }
  };
  emitChildren(null, 1);

  for (const edge of model.edges) {
    const label = edge.label?.trim() ? `|"${escapeLabel(edge.label.trim())}"|` : '';
    lines.push(`    ${edge.source} ${edgeOperator(edge)}${label} ${edge.target}`);
  }

  for (const node of model.nodes) {
    const props = styleProps([
      ['fill', node.fill],
      ['stroke', node.stroke],
      ['color', node.textColor],
    ]);
    if (props) lines.push(`    style ${node.id} ${props}`);
  }
  model.edges.forEach((edge, index) => {
    const props = styleProps([
      ['stroke', edge.stroke],
      [
        'stroke-width',
        edge.strokeWidth !== undefined && edge.strokeWidth !== 1 && edge.strokeWidth < 3
          ? `${edge.strokeWidth}px`
          : undefined,
      ],
    ]);
    if (props) lines.push(`    linkStyle ${index} ${props}`);
  });

  for (const extra of bodyExtras) lines.push(extra);

  const metadata: VisualMetadata = { v: 1, n: {}, e: [] };
  for (const node of model.nodes) {
    metadata.n = metadata.n ?? {};
    metadata.n[node.id] = [
      Math.round(node.x),
      Math.round(node.y),
      Math.round(node.width),
      Math.round(node.height),
    ];
    if (node.shape === 'actor' || node.shape === 'note') {
      metadata.s = metadata.s ?? {};
      metadata.s[node.id] = node.shape;
    }
    if (node.fontSize !== undefined) {
      metadata.f = metadata.f ?? {};
      metadata.f[node.id] = node.fontSize;
    }
  }
  metadata.e = model.edges.map((edge) => [
    edge.routing,
    edge.line,
    edge.sourceHandle ?? null,
    edge.targetHandle ?? null,
  ]);
  if (model.comments && model.comments.length > 0) metadata.c = model.comments;
  lines.push(`${METADATA_PREFIX}${JSON.stringify(metadata)}`);
  return `${lines.join('\n')}\n`;
}
