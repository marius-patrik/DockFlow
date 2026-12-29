import { defaultNodeSize } from './default-node-size';
import { detectDiagramType } from './detect-diagram-type';
import { emptyModel } from './empty-model';
import { layoutModel } from './layout-model';
import type {
  ArrowKind,
  DiagramNode,
  Direction,
  EdgeLine,
  ParseResult,
  ShapeKind,
  VisualModel,
} from './types';
import { METADATA_PREFIX, type VisualMetadata } from './visual-metadata';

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
  label?: string | undefined;
  shape?: ShapeKind | undefined;
  className?: string | undefined;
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
  strokeWidth?: number | undefined;
  label?: string | undefined;
  end: number;
}

const LABELLED_EDGE = /^(--|-\\.|==)\s+(.+?)\s+(-->|---|-\.->|-\.-|==>|===)(?=\s|$)/;
const PLAIN_EDGE = /^(<)?(-{2,}>|-{2,}[xo]|-\.->|-\.-[xo]?|-{2,}|={2,}>|={2,}[xo]?)(?=\s|\||$)/;

function parseEdgeOperator(text: string, pos: number): EdgeOperator | null {
  const rest = text.slice(pos);
  const labelled = LABELLED_EDGE.exec(rest);
  if (labelled) {
    const [, , rawLabel = '', tail = ''] = labelled;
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
  const [whole = '', tailMark, body = ''] = plain;
  let cursor = pos + whole.length;
  let label: string | undefined;
  const pipe = /^\|"([^"]*)"\|/.exec(text.slice(cursor)) ?? /^\|([^|]*)\|/.exec(text.slice(cursor));
  if (pipe) {
    label = decodeLabel(pipe[1] ?? '');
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
        const rest = (subgraph[1] ?? '').trim();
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
          id = rest.split(/\s+/)[0] ?? rest;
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
        if (classDef[1] && classDef[2]) classDefs.set(classDef[1], parseStyleProps(classDef[2]));
        continue;
      }
      const classAssign = /^class\s+([\w,-]+)\s+([A-Za-z0-9_-]+)$/.exec(statement);
      if (classAssign) {
        for (const id of (classAssign[1] ?? '').split(',')) {
          const list = nodeClasses.get(id) ?? [];
          if (classAssign[2]) list.push(classAssign[2]);
          nodeClasses.set(id, list);
        }
        continue;
      }
      const styleLine = /^style\s+([A-Za-z0-9_-]+)\s+(.+)$/.exec(statement);
      if (styleLine) {
        const node = ensureNode({ id: styleLine[1] ?? '', end: 0 });
        applyNodeStyle(node, parseStyleProps(styleLine[2] ?? ''));
        continue;
      }
      const linkStyle = /^linkStyle\s+(default|[\d,]+)\s+(.+)$/.exec(statement);
      if (linkStyle) {
        const props = parseStyleProps(linkStyle[2] ?? '');
        if (linkStyle[1] === 'default') linkStyles.set('default', props);
        else {
          for (const index of (linkStyle[1] ?? '').split(',')) {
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
    if (detectDiagramType(code) === '') {
      applyMetadata(model, metadata);
      return { kind: 'flowchart', model, warnings };
    }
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
  if (Array.isArray(metadata.c)) {
    const comments = metadata.c
      .filter(
        (comment) =>
          comment !== null &&
          typeof comment === 'object' &&
          typeof comment.id === 'string' &&
          typeof comment.text === 'string' &&
          comment.text.trim() !== '',
      )
      .slice(0, 200)
      .map((comment) => ({
        id: comment.id,
        text: comment.text.slice(0, 2000),
        nodeId: typeof comment.nodeId === 'string' ? comment.nodeId : undefined,
        createdAt:
          typeof comment.createdAt === 'string' ? comment.createdAt : new Date(0).toISOString(),
        resolved: comment.resolved === true ? true : undefined,
      }));
    if (comments.length > 0) model.comments = comments;
  }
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
