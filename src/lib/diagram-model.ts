/**
 * Visual diagram model + bidirectional Mermaid (flowchart subset) sync.
 *
 * The persisted source of truth stays the Mermaid `code` string (localStorage
 * + the Postgres `diagrams` table, which has only name/code columns — no JSON
 * column, and no migration). Everything Mermaid can express (shapes, labels,
 * subgraphs, edge labels/styles, node fill/stroke/text colour via `style`,
 * edge stroke via `linkStyle`) is generated as real Mermaid syntax. What it
 * cannot express (node positions/sizes, actor/note shapes, font size, edge
 * routing, dotted-vs-dashed, handle sides) rides in one trailing comment:
 *
 *   %% dockflow:visual {"v":1,"n":{"A":[x,y,w,h]},...}
 *
 * Mermaid ignores `%%` comments, so the code stays valid everywhere and the
 * visual layout survives the existing local + server persistence unchanged.
 *
 * Parsing covers the flowchart/graph subset: directions, node shapes
 * [] () ([]) [[]] [( )] (()) {} {{}} [/ /] [\ \] [/ \] [\ /] >], edges
 * --> --- -.-> -.- ==> === <--> --o --x (plus `-- label -->` and `-->|label|`
 * forms, chains and `A & B --> C`), subgraphs (nested), classDef/class/:::,
 * style and linkStyle lines. Anything else (click handlers, init directives,
 * frontmatter, comments, unrecognised lines) is kept verbatim in
 * `extraLines` and re-emitted on generate, so toggling/editing visually never
 * silently destroys code; the parser reports those lines as warnings.
 * Non-flowchart diagram types (sequence, class, ER, …) parse as
 * `{ kind: 'other' }` and stay code+preview only.
 */

export type ShapeKind =
  | 'rect'
  | 'rounded'
  | 'stadium'
  | 'subroutine'
  | 'database'
  | 'circle'
  | 'diamond'
  | 'hexagon'
  | 'parallelogram'
  | 'parallelogram-alt'
  | 'trapezoid'
  | 'trapezoid-alt'
  | 'asymmetric'
  | 'actor'
  | 'note'
  | 'group';

export type Direction = 'TD' | 'TB' | 'LR' | 'RL' | 'BT';
export type EdgeLine = 'solid' | 'dashed' | 'dotted';
export type ArrowKind = 'none' | 'arrow' | 'both' | 'circle' | 'cross';
export type EdgeRouting = 'bezier' | 'straight' | 'step' | 'smoothstep';

export interface DiagramNode {
  id: string;
  label: string;
  shape: ShapeKind;
  /** Position relative to parent group when parentId is set, else absolute. */
  x: number;
  y: number;
  width: number;
  height: number;
  parentId?: string;
  fill?: string;
  stroke?: string;
  textColor?: string;
  fontSize?: number;
}

export interface DiagramEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  line: EdgeLine;
  arrow: ArrowKind;
  routing: EdgeRouting;
  stroke?: string;
  strokeWidth?: number;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface VisualModel {
  direction: Direction;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  /** Unparsed lines preserved verbatim (frontmatter, click, comments, …). */
  extraLines: string[];
}

export type ParseResult =
  | { kind: 'flowchart'; model: VisualModel; warnings: string[] }
  | { kind: 'other'; diagramType: string };

export const PALETTE_SHAPES: Array<{ shape: ShapeKind; label: string; defaultLabel: string }> = [
  { shape: 'rect', label: 'Rectangle', defaultLabel: 'Node' },
  { shape: 'rounded', label: 'Rounded', defaultLabel: 'Node' },
  { shape: 'diamond', label: 'Diamond', defaultLabel: 'Decision?' },
  { shape: 'circle', label: 'Circle', defaultLabel: 'Node' },
  { shape: 'parallelogram', label: 'Parallelogram', defaultLabel: 'Input / output' },
  { shape: 'database', label: 'Database', defaultLabel: 'Database' },
  { shape: 'actor', label: 'Actor', defaultLabel: 'User' },
  { shape: 'note', label: 'Note', defaultLabel: 'Note' },
  { shape: 'group', label: 'Group', defaultLabel: 'Group' },
];

const METADATA_PREFIX = '%% dockflow:visual ';

interface VisualMetadata {
  v: 1;
  /** id -> [x, y, width, height] */
  n?: Record<string, [number, number, number, number]>;
  /** id -> shape override (actor/note and friends Mermaid cannot express) */
  s?: Record<string, ShapeKind>;
  /** id -> font size */
  f?: Record<string, number>;
  /** Per-edge (by index) [routing, line, sourceHandle, targetHandle] */
  e?: Array<[EdgeRouting, EdgeLine, string | null, string | null]>;
}

export function emptyModel(direction: Direction = 'TD'): VisualModel {
  return { direction, nodes: [], edges: [], extraLines: [] };
}

export function defaultNodeSize(
  shape: ShapeKind,
  label: string,
): { width: number; height: number } {
  if (shape === 'group') return { width: 360, height: 240 };
  if (shape === 'circle') return { width: 110, height: 110 };
  if (shape === 'actor') return { width: 90, height: 120 };
  const lines = label.split('\n');
  const longest = Math.max(...lines.map((line) => line.length), 4);
  const width = Math.min(280, Math.max(shape === 'diamond' ? 170 : 140, longest * 8 + 36));
  const height = Math.max(shape === 'diamond' ? 110 : 52, lines.length * 20 + 28);
  return { width, height };
}

let idCounter = 0;
export function newNodeId(existing: Set<string>): string {
  for (;;) {
    idCounter += 1;
    const id = `n${Date.now().toString(36)}${idCounter.toString(36)}`;
    if (!existing.has(id)) return id;
  }
}

// ---------------------------------------------------------------------------
// Generate: visual model -> Mermaid flowchart code
// ---------------------------------------------------------------------------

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
  lines.push(`${METADATA_PREFIX}${JSON.stringify(metadata)}`);
  return `${lines.join('\n')}\n`;
}

// ---------------------------------------------------------------------------
// Parse: Mermaid code -> visual model (flowchart subset)
// ---------------------------------------------------------------------------

const SHAPE_DELIMITERS: Array<{ open: string; close: string; shape: ShapeKind }> = [
  { open: '[[', close: ']]', shape: 'subroutine' },
  { open: '[(', close: ')]', shape: 'database' },
  { open: '([', close: '])', shape: 'stadium' },
  { open: '((', close: '))', shape: 'circle' },
  { open: '{{', close: '}}', shape: 'hexagon' },
  { open: '[/', close: '/]', shape: 'parallelogram' },
  { open: '[\\', close: '\\]', shape: 'parallelogram-alt' },
  { open: '[/', close: '\\]', shape: 'trapezoid' },
  { open: '[\\', close: '/]', shape: 'trapezoid-alt' },
  { open: '[', close: ']', shape: 'rect' },
  { open: '(', close: ')', shape: 'rounded' },
  { open: '{', close: '}', shape: 'diamond' },
  { open: '>', close: ']', shape: 'asymmetric' },
];

function decodeLabel(raw: string): string {
  let label = raw.trim();
  if (label.startsWith('"') && label.endsWith('"') && label.length >= 2) {
    label = label.slice(1, -1);
  }
  return label
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/#quot;/g, '"')
    .replace(/#124;/g, '|')
    .replace(/&quot;/g, '"');
}

interface NodeRef {
  id: string;
  label?: string;
  shape?: ShapeKind;
  className?: string;
  end: number;
}

/** Parse `Id`, `Id["label"]`, `Id{label}:::class`, … at `pos`. */
function parseNodeRef(text: string, pos: number): NodeRef | null {
  const idMatch = /^[A-Za-z0-9_-]+/.exec(text.slice(pos));
  if (!idMatch) return null;
  const id = idMatch[0];
  let cursor = pos + id.length;
  let label: string | undefined;
  let shape: ShapeKind | undefined;

  for (const delimiter of SHAPE_DELIMITERS) {
    if (!text.startsWith(delimiter.open, cursor)) continue;
    const contentStart = cursor + delimiter.open.length;
    let contentEnd = -1;
    if (text[contentStart] === '"') {
      const quoteEnd = text.indexOf('"', contentStart + 1);
      if (quoteEnd !== -1 && text.startsWith(delimiter.close, quoteEnd + 1)) {
        contentEnd = quoteEnd + 1;
      }
    }
    if (contentEnd === -1) {
      const closeIndex = text.indexOf(delimiter.close, contentStart);
      if (closeIndex === -1) continue;
      contentEnd = closeIndex;
    }
    label = decodeLabel(text.slice(contentStart, contentEnd));
    shape = delimiter.shape;
    cursor = contentEnd + delimiter.close.length;
    break;
  }

  let className: string | undefined;
  const classMatch = /^:::([A-Za-z0-9_-]+)/.exec(text.slice(cursor));
  if (classMatch) {
    className = classMatch[1];
    cursor += classMatch[0].length;
  }
  return { id, label, shape, className, end: cursor };
}

interface EdgeOperator {
  line: EdgeLine;
  arrow: ArrowKind;
  strokeWidth?: number;
  label?: string;
  end: number;
}

const LABELLED_EDGE = /^(--|-\\.|==)\s+(.+?)\s+(-->|---|-\.->|-\.-|==>|===)(?=\s|$)/;
const PLAIN_EDGE = /^(<)?(-{2,}>|-{2,}[xo]|-\.->|-\.-[xo]?|-{2,}|={2,}>|={2,}[xo]?)(?=\s|\||$)/;

function parseEdgeOperator(text: string, pos: number): EdgeOperator | null {
  const rest = text.slice(pos);
  const labelled = LABELLED_EDGE.exec(rest);
  if (labelled) {
    const [, , rawLabel, tail] = labelled;
    return {
      line: tail.includes('.') ? 'dashed' : 'solid',
      arrow: tail.endsWith('>') ? 'arrow' : 'none',
      strokeWidth: tail.startsWith('=') ? 3 : undefined,
      label: decodeLabel(rawLabel),
      end: pos + labelled[0].length,
    };
  }
  const plain = PLAIN_EDGE.exec(rest);
  if (!plain) return null;
  const [whole, tailMark, body] = plain;
  let cursor = pos + whole.length;
  let label: string | undefined;
  const pipe = /^\|"([^"]*)"\|/.exec(text.slice(cursor)) ?? /^\|([^|]*)\|/.exec(text.slice(cursor));
  if (pipe) {
    label = decodeLabel(pipe[1]);
    cursor += pipe[0].length;
  }
  return {
    line: body.includes('.') ? 'dashed' : 'solid',
    arrow: tailMark
      ? 'both'
      : body.endsWith('>')
        ? 'arrow'
        : body.endsWith('o')
          ? 'circle'
          : body.endsWith('x')
            ? 'cross'
            : 'none',
    strokeWidth: body.startsWith('=') ? 3 : undefined,
    label,
    end: cursor,
  };
}

function parseStyleProps(raw: string): Record<string, string> {
  const props: Record<string, string> = {};
  for (const part of raw.split(',')) {
    const colon = part.indexOf(':');
    if (colon === -1) continue;
    props[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
  }
  return props;
}

function applyNodeStyle(node: DiagramNode, props: Record<string, string>): void {
  if (props.fill) node.fill = props.fill;
  if (props.stroke) node.stroke = props.stroke;
  if (props.color) node.textColor = props.color;
  const fontSize = props['font-size'] ? Number.parseFloat(props['font-size']) : NaN;
  if (!Number.isNaN(fontSize)) node.fontSize = fontSize;
}

export function detectDiagramType(code: string): string {
  for (const rawLine of code.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%') || line === '---') continue;
    const word = /^[A-Za-z][\w-]*/.exec(line)?.[0] ?? '';
    if (word === 'title' || word === 'config') continue;
    return word;
  }
  return '';
}

export function parseMermaid(code: string): ParseResult {
  let metadata: VisualMetadata | null = null;
  const rawLines = code.split('\n');
  const lines: string[] = [];
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith(METADATA_PREFIX.trim())) {
      try {
        metadata = JSON.parse(trimmed.slice(METADATA_PREFIX.trim().length)) as VisualMetadata;
      } catch {
        metadata = null;
      }
      continue;
    }
    lines.push(rawLine);
  }

  const model = emptyModel();
  const warnings: string[] = [];
  const nodesById = new Map<string, DiagramNode>();
  const classDefs = new Map<string, Record<string, string>>();
  const nodeClasses = new Map<string, string[]>();
  const linkStyles = new Map<number | 'default', Record<string, string>>();
  const groupStack: string[] = [];
  let headerSeen = false;
  let inFrontmatter = false;
  let frontmatterDone = false;

  const ensureNode = (ref: NodeRef): DiagramNode => {
    let node = nodesById.get(ref.id);
    if (!node) {
      const shape = ref.shape ?? 'rect';
      const label = ref.label ?? ref.id;
      const size = defaultNodeSize(shape, label);
      node = {
        id: ref.id,
        label,
        shape,
        x: 0,
        y: 0,
        width: size.width,
        height: size.height,
        parentId: groupStack[groupStack.length - 1],
      };
      nodesById.set(ref.id, node);
      model.nodes.push(node);
    } else {
      if (ref.shape) node.shape = ref.shape;
      if (ref.label !== undefined) node.label = ref.label;
      const parent = groupStack[groupStack.length - 1];
      if (parent && node.parentId === undefined && node.shape !== 'group') {
        node.parentId = parent;
      }
    }
    if (ref.className) {
      const list = nodeClasses.get(ref.id) ?? [];
      list.push(ref.className);
      nodeClasses.set(ref.id, list);
    }
    return node;
  };

  const preserve = (line: string, warn: boolean) => {
    model.extraLines.push(line);
    if (warn) warnings.push(line.trim());
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (!frontmatterDone && line === '---') {
      inFrontmatter = !inFrontmatter;
      if (!inFrontmatter) frontmatterDone = true;
      preserve(rawLine, false);
      continue;
    }
    if (inFrontmatter) {
      preserve(rawLine, false);
      continue;
    }
    if (line.startsWith('%%')) {
      preserve(rawLine, false);
      continue;
    }

    if (!headerSeen) {
      const header = /^(flowchart|graph)(?:\s+(TD|TB|LR|RL|BT))?\s*$/.exec(line);
      if (!header) {
        return { kind: 'other', diagramType: detectDiagramType(code) || 'unknown' };
      }
      model.direction = (header[2] as Direction | undefined) ?? 'TD';
      headerSeen = true;
      continue;
    }

    // Statements may be `;`-separated on one line (outside quotes).
    const statements = line.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    for (const rawStatement of statements) {
      const statement = rawStatement.trim();
      if (!statement) continue;

      const subgraph = /^subgraph\s+(.+)$/.exec(statement);
      if (subgraph) {
        const rest = subgraph[1].trim();
        const ref = parseNodeRef(rest, 0);
        let id: string;
        let label: string;
        if (ref && ref.end === rest.length) {
          id = ref.id;
          label = ref.label ?? ref.id;
        } else if (rest.startsWith('"')) {
          label = decodeLabel(rest);
          id = `group${model.nodes.filter((n) => n.shape === 'group').length + 1}`;
        } else {
          id = rest.split(/\s+/)[0];
          label = rest;
        }
        let group = nodesById.get(id);
        if (!group) {
          group = {
            id,
            label,
            shape: 'group',
            x: 0,
            y: 0,
            width: 360,
            height: 240,
            parentId: groupStack[groupStack.length - 1],
          };
          nodesById.set(id, group);
          model.nodes.push(group);
        } else {
          group.shape = 'group';
          group.label = label;
        }
        groupStack.push(id);
        continue;
      }
      if (statement === 'end') {
        groupStack.pop();
        continue;
      }
      if (/^direction\s+/.test(statement)) {
        preserve(`    ${statement}`, true);
        continue;
      }
      const classDef = /^classDef\s+([A-Za-z0-9_-]+)\s+(.+)$/.exec(statement);
      if (classDef) {
        classDefs.set(classDef[1], parseStyleProps(classDef[2]));
        continue;
      }
      const classAssign = /^class\s+([\w,-]+)\s+([A-Za-z0-9_-]+)$/.exec(statement);
      if (classAssign) {
        for (const id of classAssign[1].split(',')) {
          const list = nodeClasses.get(id) ?? [];
          list.push(classAssign[2]);
          nodeClasses.set(id, list);
        }
        continue;
      }
      const styleLine = /^style\s+([A-Za-z0-9_-]+)\s+(.+)$/.exec(statement);
      if (styleLine) {
        const node = ensureNode({ id: styleLine[1], end: 0 });
        applyNodeStyle(node, parseStyleProps(styleLine[2]));
        continue;
      }
      const linkStyle = /^linkStyle\s+(default|[\d,]+)\s+(.+)$/.exec(statement);
      if (linkStyle) {
        const props = parseStyleProps(linkStyle[2]);
        if (linkStyle[1] === 'default') linkStyles.set('default', props);
        else {
          for (const index of linkStyle[1].split(',')) {
            linkStyles.set(Number(index), props);
          }
        }
        continue;
      }

      // Node / edge statement: refs joined by `&`, chained by operators.
      const parsed = parseNodeEdgeStatement(statement, ensureNode, model);
      if (!parsed) preserve(`    ${statement}`, true);
    }
  }

  if (!headerSeen) {
    // Empty / comment-only code opens as a blank visual canvas.
    if (detectDiagramType(code) === '') return { kind: 'flowchart', model, warnings };
    return { kind: 'other', diagramType: detectDiagramType(code) };
  }

  for (const [id, classes] of nodeClasses) {
    const node = nodesById.get(id);
    if (!node) continue;
    for (const className of classes) {
      const props = classDefs.get(className);
      if (props) applyNodeStyle(node, props);
    }
  }
  model.edges.forEach((edge, index) => {
    const props = { ...linkStyles.get('default'), ...linkStyles.get(index) };
    if (props.stroke) edge.stroke = props.stroke;
    const width = props['stroke-width'] ? Number.parseFloat(props['stroke-width']) : NaN;
    if (!Number.isNaN(width) && edge.strokeWidth === undefined) edge.strokeWidth = width;
    if (props['stroke-dasharray'] && edge.line === 'solid') edge.line = 'dashed';
  });

  const positioned = applyMetadata(model, metadata);
  layoutModel(model, positioned);
  return { kind: 'flowchart', model, warnings };
}

function parseNodeEdgeStatement(
  statement: string,
  ensureNode: (ref: NodeRef) => DiagramNode,
  model: VisualModel,
): boolean {
  let pos = 0;
  const skipSpace = () => {
    while (statement[pos] === ' ') pos += 1;
  };
  const parseRefGroup = (): DiagramNode[] | null => {
    const group: DiagramNode[] = [];
    for (;;) {
      skipSpace();
      const ref = parseNodeRef(statement, pos);
      if (!ref) return null;
      group.push(ensureNode(ref));
      pos = ref.end;
      skipSpace();
      if (statement[pos] === '&') {
        pos += 1;
        continue;
      }
      return group;
    }
  };

  let sources = parseRefGroup();
  if (!sources) return false;
  for (;;) {
    skipSpace();
    if (pos >= statement.length) return true;
    const operator = parseEdgeOperator(statement, pos);
    if (!operator) return false;
    pos = operator.end;
    const targets = parseRefGroup();
    if (!targets) return false;
    for (const source of sources) {
      for (const target of targets) {
        model.edges.push({
          id: `e${model.edges.length}-${source.id}-${target.id}`,
          source: source.id,
          target: target.id,
          label: operator.label,
          line: operator.line,
          arrow: operator.arrow,
          routing: 'bezier',
          strokeWidth: operator.strokeWidth,
        });
      }
    }
    sources = targets;
  }
}

function applyMetadata(model: VisualModel, metadata: VisualMetadata | null): Set<string> {
  const positioned = new Set<string>();
  if (!metadata) return positioned;
  for (const node of model.nodes) {
    const saved = metadata.n?.[node.id];
    if (saved) {
      [node.x, node.y, node.width, node.height] = saved;
      positioned.add(node.id);
    }
    const shape = metadata.s?.[node.id];
    if (shape) node.shape = shape;
    const fontSize = metadata.f?.[node.id];
    if (fontSize !== undefined) node.fontSize = fontSize;
  }
  model.edges.forEach((edge, index) => {
    const saved = metadata.e?.[index];
    if (!saved) return;
    edge.routing = saved[0];
    // Only the dotted/dashed distinction needs metadata; solid stays solid.
    if (edge.line === 'dashed' && saved[1] === 'dotted') edge.line = 'dotted';
    if (saved[2]) edge.sourceHandle = saved[2];
    if (saved[3]) edge.targetHandle = saved[3];
  });
  return positioned;
}

// ---------------------------------------------------------------------------
// Layout (when no saved positions): layered, recursive through subgraphs
// ---------------------------------------------------------------------------

const GAP_MAIN = 90;
const GAP_CROSS = 48;
const GROUP_PADDING = 36;
const GROUP_HEADER = 34;

export function layoutModel(model: VisualModel, positioned: Set<string>): void {
  const leaves = model.nodes.filter((node) => node.shape !== 'group');
  if (leaves.length === 0) return;
  const positionedLeaves = leaves.filter((node) => positioned.has(node.id)).length;
  if (positionedLeaves >= Math.ceil(leaves.length / 2) && positionedLeaves > 0) {
    // Mostly saved layout: keep it, cascade newcomers below the bounding box.
    let maxY = 0;
    let minX = Number.POSITIVE_INFINITY;
    for (const node of model.nodes) {
      if (!positioned.has(node.id)) continue;
      maxY = Math.max(maxY, node.y + node.height);
      minX = Math.min(minX, node.x);
    }
    let cursorX = Number.isFinite(minX) ? minX : 0;
    for (const node of model.nodes) {
      if (positioned.has(node.id)) continue;
      node.x = cursorX;
      node.y = maxY + GAP_MAIN;
      cursorX += node.width + GAP_CROSS;
    }
    fitGroups(model);
    return;
  }
  layoutContainer(model, null);
}

function childrenOf(model: VisualModel, parentId: string | null): DiagramNode[] {
  const ids = new Set(model.nodes.map((node) => node.id));
  return model.nodes.filter((node) => {
    const parent = node.parentId && ids.has(node.parentId) ? node.parentId : null;
    return parent === parentId;
  });
}

/** Lay out direct children of a container; returns the content size. */
function layoutContainer(
  model: VisualModel,
  parentId: string | null,
): { width: number; height: number } {
  const children = childrenOf(model, parentId);
  if (children.length === 0) return { width: 0, height: 0 };
  for (const child of children) {
    if (child.shape === 'group') {
      const inner = layoutContainer(model, child.id);
      child.width = Math.max(240, inner.width + GROUP_PADDING * 2);
      child.height = Math.max(160, inner.height + GROUP_PADDING * 2 + GROUP_HEADER);
    }
  }

  const childIds = new Set(children.map((child) => child.id));
  const ancestorInContainer = (id: string): string | null => {
    let current: DiagramNode | undefined = model.nodes.find((node) => node.id === id);
    while (current) {
      if (childIds.has(current.id)) return current.id;
      current = current.parentId
        ? model.nodes.find((node) => node.id === current?.parentId)
        : undefined;
    }
    return null;
  };
  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>(children.map((child) => [child.id, 0]));
  for (const edge of model.edges) {
    const source = ancestorInContainer(edge.source);
    const target = ancestorInContainer(edge.target);
    if (!source || !target || source === target) continue;
    const list = outgoing.get(source) ?? [];
    if (!list.includes(target)) {
      list.push(target);
      outgoing.set(source, list);
      indegree.set(target, (indegree.get(target) ?? 0) + 1);
    }
  }
  // Longest-path layering (cycle-safe: bounded relaxation passes).
  const layer = new Map<string, number>(children.map((child) => [child.id, 0]));
  for (let pass = 0; pass < children.length; pass += 1) {
    let changed = false;
    for (const [source, targets] of outgoing) {
      for (const target of targets) {
        const next = (layer.get(source) ?? 0) + 1;
        if (next > (layer.get(target) ?? 0) && next <= children.length) {
          layer.set(target, next);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  // Nodes in cycles with no entry point keep layer 0 via relaxation bound;
  // pull pure-cycle members apart by appearance order if all share a layer.
  const layers = new Map<number, DiagramNode[]>();
  for (const child of children) {
    const key = layer.get(child.id) ?? 0;
    const list = layers.get(key) ?? [];
    list.push(child);
    layers.set(key, list);
  }
  const horizontal = model.direction === 'LR' || model.direction === 'RL';
  const reverse = model.direction === 'RL' || model.direction === 'BT';
  const sortedLayers = [...layers.entries()].sort((a, b) => a[0] - b[0]);
  const layerMainSize = sortedLayers.map(([, nodes]) =>
    Math.max(...nodes.map((node) => (horizontal ? node.width : node.height))),
  );
  const layerCrossSize = sortedLayers.map(
    ([, nodes]) =>
      nodes.reduce((sum, node) => sum + (horizontal ? node.height : node.width), 0) +
      GAP_CROSS * (nodes.length - 1),
  );
  const totalMain =
    layerMainSize.reduce((sum, size) => sum + size, 0) + GAP_MAIN * (sortedLayers.length - 1);
  const totalCross = Math.max(...layerCrossSize, 0);

  let mainCursor = 0;
  sortedLayers.forEach(([, nodes], layerIndex) => {
    let crossCursor = (totalCross - layerCrossSize[layerIndex]) / 2;
    for (const node of nodes) {
      const main = reverse
        ? totalMain - mainCursor - (horizontal ? node.width : node.height)
        : mainCursor;
      const cross =
        crossCursor +
        ((horizontal ? node.height : node.width) - (horizontal ? node.height : node.width)) / 2;
      if (horizontal) {
        node.x = main;
        node.y = cross;
      } else {
        node.x = cross;
        node.y = main;
      }
      crossCursor += (horizontal ? node.height : node.width) + GAP_CROSS;
    }
    mainCursor += layerMainSize[layerIndex] + GAP_MAIN;
  });

  if (parentId !== null) {
    for (const child of children) {
      child.x += GROUP_PADDING;
      child.y += GROUP_PADDING + GROUP_HEADER;
    }
  }
  return {
    width: horizontal ? totalMain : totalCross,
    height: horizontal ? totalCross : totalMain,
  };
}

/** Resize/reposition groups around their (already positioned) children. */
export function fitGroups(model: VisualModel): void {
  const groups = model.nodes
    .filter((node) => node.shape === 'group')
    .sort((a, b) => depthOf(model, b) - depthOf(model, a));
  for (const group of groups) {
    const children = model.nodes.filter((node) => node.parentId === group.id);
    if (children.length === 0) continue;
    const minX = Math.min(...children.map((node) => node.x));
    const minY = Math.min(...children.map((node) => node.y));
    const maxX = Math.max(...children.map((node) => node.x + node.width));
    const maxY = Math.max(...children.map((node) => node.y + node.height));
    // Children are parent-relative; shift them so the group box hugs them.
    const shiftX = GROUP_PADDING - minX;
    const shiftY = GROUP_PADDING + GROUP_HEADER - minY;
    for (const child of children) {
      child.x += shiftX;
      child.y += shiftY;
    }
    group.width = maxX - minX + GROUP_PADDING * 2;
    group.height = maxY - minY + GROUP_PADDING * 2 + GROUP_HEADER;
  }
}

function depthOf(model: VisualModel, node: DiagramNode): number {
  let depth = 0;
  let current: DiagramNode | undefined = node;
  while (current?.parentId) {
    depth += 1;
    current = model.nodes.find((candidate) => candidate.id === current?.parentId);
  }
  return depth;
}

// ---------------------------------------------------------------------------
// Visual templates (created as new diagrams; code generated from the model)
// ---------------------------------------------------------------------------

function templateNode(
  id: string,
  label: string,
  shape: ShapeKind,
  x: number,
  y: number,
  parentId?: string,
): DiagramNode {
  const size = defaultNodeSize(shape, label);
  return { id, label, shape, x, y, width: size.width, height: size.height, parentId };
}

function templateEdge(
  source: string,
  target: string,
  label?: string,
  extra: Partial<DiagramEdge> = {},
): DiagramEdge {
  return {
    id: `e-${source}-${target}`,
    source,
    target,
    label,
    line: 'solid',
    arrow: 'arrow',
    routing: 'smoothstep',
    ...extra,
  };
}

export const VISUAL_TEMPLATES: Array<{ name: string; model: VisualModel }> = [
  {
    name: 'Blank flowchart',
    model: emptyModel('TD'),
  },
  {
    name: 'Flowchart',
    model: {
      direction: 'TD',
      extraLines: [],
      nodes: [
        templateNode('start', 'Start', 'stadium', 220, 0),
        templateNode('decision', 'Works?', 'diamond', 205, 130),
        templateNode('ship', 'Ship it', 'rect', 420, 300),
        templateNode('fix', 'Fix it', 'rect', 40, 300),
        templateNode('done', 'Done', 'stadium', 420, 440),
      ],
      edges: [
        templateEdge('start', 'decision'),
        templateEdge('decision', 'ship', 'Yes'),
        templateEdge('decision', 'fix', 'No'),
        templateEdge('fix', 'decision'),
        templateEdge('ship', 'done'),
      ],
    },
  },
  {
    name: 'Process with groups',
    model: {
      direction: 'LR',
      extraLines: [],
      nodes: [
        { ...templateNode('intake', 'Intake', 'group', 0, 0), width: 300, height: 300 },
        templateNode('request', 'Request', 'rounded', 70, 90, 'intake'),
        templateNode('triage', 'Triage', 'diamond', 60, 200, 'intake'),
        { ...templateNode('delivery', 'Delivery', 'group', 420, 0), width: 340, height: 300 },
        templateNode('build', 'Build', 'rect', 60, 90, 'delivery'),
        templateNode('release', 'Release', 'rect', 60, 200, 'delivery'),
        templateNode('user', 'User', 'actor', 860, 80),
        templateNode('db', 'PostgreSQL', 'database', 860, 260),
      ],
      edges: [
        templateEdge('request', 'triage'),
        templateEdge('triage', 'build', 'Accepted'),
        templateEdge('build', 'release'),
        templateEdge('release', 'user', 'Notifies'),
        templateEdge('build', 'db', 'Writes', { line: 'dashed' }),
      ],
    },
  },
  {
    name: 'Org chart',
    model: {
      direction: 'TD',
      extraLines: [],
      nodes: [
        templateNode('lead', 'Team lead', 'rect', 330, 0),
        templateNode('eng', 'Engineering', 'rounded', 60, 150),
        templateNode('design', 'Design', 'rounded', 330, 150),
        templateNode('ops', 'Operations', 'rounded', 600, 150),
        templateNode('frontend', 'Frontend', 'rect', 0, 300),
        templateNode('backend', 'Backend', 'rect', 190, 300),
        templateNode('research', 'Research', 'rect', 420, 300),
        templateNode('support', 'Support', 'rect', 640, 300),
      ],
      edges: [
        templateEdge('lead', 'eng', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('lead', 'design', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('lead', 'ops', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('eng', 'frontend', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('eng', 'backend', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('design', 'research', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('ops', 'support', undefined, { arrow: 'none', routing: 'step' }),
      ],
    },
  },
  {
    name: 'System architecture',
    model: {
      direction: 'LR',
      extraLines: [],
      nodes: [
        templateNode('user', 'User', 'actor', 0, 140),
        { ...templateNode('client', 'Client', 'group', 200, 40), width: 300, height: 320 },
        templateNode('ui', 'React UI', 'rect', 70, 80, 'client'),
        templateNode('editor', 'Visual editor', 'rect', 70, 200, 'client'),
        { ...templateNode('server', 'Server', 'group', 620, 40), width: 300, height: 320 },
        templateNode('api', 'Bun API', 'rect', 80, 80, 'server'),
        templateNode('auth', 'Better Auth', 'rounded', 70, 200, 'server'),
        templateNode('db', 'PostgreSQL', 'database', 1040, 140),
        templateNode('note', 'Diagrams persist\nlocal + account', 'note', 1020, 320),
      ],
      edges: [
        templateEdge('user', 'ui', 'Uses'),
        templateEdge('ui', 'editor'),
        templateEdge('ui', 'api', 'tRPC'),
        templateEdge('api', 'auth'),
        templateEdge('api', 'db', 'SQL'),
        templateEdge('editor', 'db', 'Autosaves', { line: 'dotted' }),
      ],
    },
  },
];
