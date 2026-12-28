import { createGraph, parseGraphData, regenerateGraph, transposeGraphData } from './graphs';
import {
  type ActionDef,
  type ActionStep,
  type DataSet,
  defaultAppearance,
  fillItem,
  newId,
  nodeBounds,
  solidPaint,
  strokeItem,
  translateNode,
  type VariableDef,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';

/**
 * Variables/data sets, graphs, actions and the Dockflow script API
 * (parity §19/§20). Pure document transforms: the panel and the server
 * procedures run the same engine, and every operation is an MCP tool
 * through the illustrator router.
 */

const esc = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (value: string) =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

function mapNodes(nodes: VectorNode[], fn: (node: VectorNode) => VectorNode): VectorNode[] {
  return nodes.map((node) => {
    const next = fn(node);
    return next.kind === 'group' ? { ...next, children: mapNodes(next.children, fn) } : next;
  });
}

export function findNode(doc: VectorDocument, id: string): VectorNode | null {
  let found: VectorNode | null = null;
  mapNodes(doc.nodes, (node) => {
    if (node.id === id) found = node;
    return node;
  });
  return found;
}

/** Capture current artwork state as a data set (§19). */
export function captureDataSet(doc: VectorDocument, name: string): DataSet {
  const values: DataSet['values'] = {};
  for (const variable of doc.variables) {
    const node = variable.nodeId ? findNode(doc, variable.nodeId) : null;
    if (variable.kind === 'visibility') values[variable.id] = node?.visible ?? true;
    else if (variable.kind === 'text') values[variable.id] = node?.kind === 'text' ? node.text : '';
    else if (variable.kind === 'linked-file')
      values[variable.id] = node?.kind === 'image' ? (node.linkPath ?? node.src ?? '') : '';
    else {
      const graph = doc.graphs.find((g) => g.nodeId === variable.nodeId);
      values[variable.id] = graph ? JSON.stringify(graph.data) : '[]';
    }
  }
  return { id: newId('dataset'), name, values };
}

/** Apply a data set to the artwork: visibility/text/image/graph swaps. */
export function applyDataSet(doc: VectorDocument, dataSet: DataSet): VectorDocument {
  let next: VectorDocument = { ...doc, nodes: doc.nodes, graphs: [...doc.graphs] };
  for (const variable of doc.variables) {
    const value = dataSet.values[variable.id];
    if (value === undefined || !variable.nodeId) continue;
    if (variable.kind === 'graph-data') {
      try {
        const data = JSON.parse(String(value)) as number[][];
        next = {
          ...next,
          graphs: next.graphs.map((g) => (g.nodeId === variable.nodeId ? { ...g, data } : g)),
        };
        const graph = next.graphs.find((g) => g.nodeId === variable.nodeId);
        if (graph) next = regenerateGraph(next, graph);
      } catch {
        // Invalid graph payload leaves the graph untouched.
      }
      continue;
    }
    next = {
      ...next,
      nodes: mapNodes(next.nodes, (node) => {
        if (node.id !== variable.nodeId) return node;
        if (variable.kind === 'visibility') return { ...node, visible: value === true };
        if (variable.kind === 'text' && node.kind === 'text')
          return { ...node, text: String(value), glyphSubpaths: undefined };
        if (variable.kind === 'linked-file' && node.kind === 'image') {
          const source = String(value);
          return source.startsWith('data:')
            ? { ...node, src: source, embedded: true, linkStatus: 'ok' as const }
            : { ...node, linkPath: source, embedded: false, linkStatus: 'ok' as const };
        }
        return node;
      }),
    };
  }
  return next;
}

/** Variable library XML export (Illustrator-compatible shape, §19). */
export function exportVariablesXml(doc: VectorDocument): string {
  const vars = doc.variables
    .map(
      (v) =>
        `    <variable varName="${esc(v.name)}" trait="http://ns.adobe.com/Variables/1.0/${v.kind}" category="&ns_vars;"/>`,
    )
    .join('\n');
  const sets = doc.dataSets
    .map((set) => {
      const values = doc.variables
        .map((v) => {
          const value = set.values[v.id];
          if (v.kind === 'visibility')
            return `      <v:${esc(v.name)}><v:visibility>${value === true}</v:visibility></v:${esc(v.name)}>`;
          if (v.kind === 'linked-file')
            return `      <v:${esc(v.name)}><v:fileref>${esc(String(value ?? ''))}</v:fileref></v:${esc(v.name)}>`;
          return `      <v:${esc(v.name)}><p>${esc(String(value ?? ''))}</p></v:${esc(v.name)}>`;
        })
        .join('\n');
      return `    <v:sampleDataSet dataSetName="${esc(set.name)}">\n${values}\n    </v:sampleDataSet>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:v="http://ns.adobe.com/Variables/1.0/" xmlns:xlink="http://www.w3.org/1999/xlink">\n  <variableSets xmlns="http://ns.adobe.com/Variables/1.0/">\n    <variableSet locked="none" varSetName="binding1">\n      <variables>\n${vars}\n      </variables>\n      <v:sampleDataSets>\n${sets}\n      </v:sampleDataSets>\n    </variableSet>\n  </variableSets>\n</svg>\n`;
}

/** Variable library XML import; bindings re-attach by variable name. */
export function importVariablesXml(
  doc: VectorDocument,
  xml: string,
): { document: VectorDocument; variables: number; dataSets: number } {
  const variables: VariableDef[] = [];
  const varRe = /<variable\s+varName="([^"]+)"\s+trait="[^"]*\/([a-z-]+)"/g;
  for (let m = varRe.exec(xml); m; m = varRe.exec(xml)) {
    const kind = (
      ['visibility', 'text', 'linked-file', 'graph-data'].includes(m[2] ?? '') ? m[2] : 'text'
    ) as VariableDef['kind'];
    const existing = doc.variables.find((v) => v.name === unesc(m[1] ?? ''));
    variables.push({
      id: existing?.id ?? newId('variable'),
      name: unesc(m[1] ?? ''),
      kind,
      nodeId: existing?.nodeId,
    });
  }
  const dataSets: DataSet[] = [];
  const setRe = /<v:sampleDataSet\s+dataSetName="([^"]+)">([\s\S]*?)<\/v:sampleDataSet>/g;
  for (let m = setRe.exec(xml); m; m = setRe.exec(xml)) {
    const values: DataSet['values'] = {};
    for (const variable of variables) {
      const block = new RegExp(
        `<v:${variable.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}>([\\s\\S]*?)</v:${variable.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}>`,
      ).exec(m[2] ?? '');
      if (!block) continue;
      const inner = block[1];
      if (inner === undefined) continue;
      if (variable.kind === 'visibility') values[variable.id] = /<v:visibility>true/.test(inner);
      else {
        const fileref = /<v:fileref>([\s\S]*?)<\/v:fileref>/.exec(inner);
        const para = /<p>([\s\S]*?)<\/p>/.exec(inner);
        values[variable.id] = unesc(fileref?.[1] ?? para?.[1] ?? '');
      }
    }
    dataSets.push({ id: newId('dataset'), name: unesc(m[1] ?? ''), values });
  }
  return {
    document: { ...doc, variables, dataSets },
    variables: variables.length,
    dataSets: dataSets.length,
  };
}

// ---------------------------------------------------------------- actions

export const ACTION_OPS = [
  'select-all',
  'deselect',
  'move',
  'scale',
  'rotate',
  'recolor-fill',
  'set-opacity',
  'align-left',
  'align-center',
  'align-right',
  'align-top',
  'align-middle',
  'align-bottom',
  'duplicate',
  'delete',
  'group',
  'ungroup',
  'apply-data-set',
  'trace',
  'expand-graph',
] as const;

function selectedNodes(doc: VectorDocument, ids: string[]): VectorNode[] {
  return ids.length > 0 ? doc.nodes.filter((n) => ids.includes(n.id)) : doc.nodes;
}

/** Execute one action step; returns the document + any stop message. */
export function runActionStep(
  doc: VectorDocument,
  step: ActionStep,
  selection: string[],
): { document: VectorDocument; selection: string[]; stopped?: string; log: string } {
  if (step.type === 'stop')
    return {
      document: doc,
      selection,
      stopped: step.message ?? 'Stop',
      log: `stop: ${step.message ?? ''}`,
    };
  if (step.type === 'conditional') {
    const holds =
      step.condition === 'has-selection'
        ? selection.length > 0
        : step.condition === 'no-selection'
          ? selection.length === 0
          : step.condition === 'has-text'
            ? doc.nodes.some((n) => n.kind === 'text')
            : doc.nodes.length > 0;
    if (!holds) return { document: doc, selection, log: `conditional ${step.condition}: skipped` };
  }
  const op = step.op ?? '';
  const num = (key: string, fallback: number) =>
    typeof step.params?.[key] === 'number' ? (step.params[key] as number) : fallback;
  const targets = selectedNodes(doc, selection);
  const targetIds = new Set(targets.map((n) => n.id));
  const replace = (fn: (node: VectorNode) => VectorNode | null): VectorDocument => ({
    ...doc,
    nodes: doc.nodes.flatMap((node) => {
      if (!targetIds.has(node.id)) return [node];
      const next = fn(node);
      return next ? [next] : [];
    }),
  });
  switch (op) {
    case 'select-all':
      return { document: doc, selection: doc.nodes.map((n) => n.id), log: 'select-all' };
    case 'deselect':
      return { document: doc, selection: [], log: 'deselect' };
    case 'move': {
      const dx = num('dx', 10);
      const dy = num('dy', 0);
      return {
        document: replace((n) => translateNode(n, dx, dy)),
        selection,
        log: `move ${dx},${dy}`,
      };
    }
    case 'duplicate': {
      const copies = targets.map((n) => ({
        ...translateNode(n, num('dx', 16), num('dy', 16)),
        id: newId('copy'),
        name: `${n.name} copy`,
      }));
      return {
        document: { ...doc, nodes: [...doc.nodes, ...copies] },
        selection: copies.map((c) => c.id),
        log: `duplicate ${copies.length}`,
      };
    }
    case 'delete':
      return { document: replace(() => null), selection: [], log: `delete ${targets.length}` };
    case 'recolor-fill': {
      const color = String(step.params?.color ?? '#e03131');
      return {
        document: replace((n) => ({
          ...n,
          appearance: {
            ...n.appearance,
            items: n.appearance.items.map((item) =>
              item.kind === 'fill' ? { ...item, paint: solidPaint(color) } : item,
            ),
          },
        })),
        selection,
        log: `recolor-fill ${color}`,
      };
    }
    case 'set-opacity': {
      const opacity = Math.max(0, Math.min(1, num('opacity', 0.5)));
      return {
        document: replace((n) => ({ ...n, appearance: { ...n.appearance, opacity } })),
        selection,
        log: `set-opacity ${opacity}`,
      };
    }
    case 'scale':
    case 'rotate': {
      const factor = num('factor', 1.1);
      const angle = (num('angle', 15) * Math.PI) / 180;
      const bounds = targets.map((n) => nodeBounds(n));
      const cx = bounds.length
        ? (Math.min(...bounds.map((b) => b.x)) + Math.max(...bounds.map((b) => b.x + b.width))) / 2
        : 0;
      const cy = bounds.length
        ? (Math.min(...bounds.map((b) => b.y)) + Math.max(...bounds.map((b) => b.y + b.height))) / 2
        : 0;
      const mapPoint = (p: Vec): Vec =>
        op === 'scale'
          ? { x: cx + (p.x - cx) * factor, y: cy + (p.y - cy) * factor }
          : {
              x: cx + (p.x - cx) * Math.cos(angle) - (p.y - cy) * Math.sin(angle),
              y: cy + (p.x - cx) * Math.sin(angle) + (p.y - cy) * Math.cos(angle),
            };
      return {
        document: replace((n) => {
          if (n.kind === 'path')
            return {
              ...n,
              subpaths: n.subpaths.map((sp) => ({
                closed: sp.closed,
                anchors: sp.anchors.map((a) => ({
                  point: mapPoint(a.point),
                  inHandle: a.inHandle ? mapPoint(a.inHandle) : undefined,
                  outHandle: a.outHandle ? mapPoint(a.outHandle) : undefined,
                  smooth: a.smooth,
                })),
              })),
            };
          if (n.kind === 'group') return n;
          const b = nodeBounds(n);
          const tl = mapPoint({ x: b.x, y: b.y });
          const br = mapPoint({ x: b.x + b.width, y: b.y + b.height });
          return {
            ...n,
            x: Math.min(tl.x, br.x),
            y: Math.min(tl.y, br.y),
            ...(n.kind === 'shape' || n.kind === 'image' || n.kind === 'symbol'
              ? { width: Math.abs(br.x - tl.x), height: Math.abs(br.y - tl.y) }
              : {}),
          } as VectorNode;
        }),
        selection,
        log: op === 'scale' ? `scale ${factor}` : `rotate ${num('angle', 15)}`,
      };
    }
    case 'align-left':
    case 'align-center':
    case 'align-right':
    case 'align-top':
    case 'align-middle':
    case 'align-bottom': {
      if (targets.length === 0) return { document: doc, selection, log: `${op}: nothing selected` };
      const bounds = targets.map((n) => nodeBounds(n));
      const minX = Math.min(...bounds.map((b) => b.x));
      const maxX = Math.max(...bounds.map((b) => b.x + b.width));
      const minY = Math.min(...bounds.map((b) => b.y));
      const maxY = Math.max(...bounds.map((b) => b.y + b.height));
      return {
        document: replace((n) => {
          const b = nodeBounds(n);
          const dx =
            op === 'align-left'
              ? minX - b.x
              : op === 'align-right'
                ? maxX - (b.x + b.width)
                : op === 'align-center'
                  ? (minX + maxX) / 2 - (b.x + b.width / 2)
                  : 0;
          const dy =
            op === 'align-top'
              ? minY - b.y
              : op === 'align-bottom'
                ? maxY - (b.y + b.height)
                : op === 'align-middle'
                  ? (minY + maxY) / 2 - (b.y + b.height / 2)
                  : 0;
          return translateNode(n, dx, dy);
        }),
        selection,
        log: op,
      };
    }
    case 'group': {
      if (targets.length === 0) return { document: doc, selection, log: 'group: nothing selected' };
      const appearance = defaultAppearance();
      appearance.items = [];
      const group: VectorNode = {
        kind: 'group',
        id: newId('group'),
        name: 'Group',
        children: targets,
        appearance,
        visible: true,
        locked: false,
      };
      return {
        document: { ...doc, nodes: [...doc.nodes.filter((n) => !targetIds.has(n.id)), group] },
        selection: [group.id],
        log: `group ${targets.length}`,
      };
    }
    case 'ungroup': {
      const children = targets.flatMap((n) => (n.kind === 'group' ? n.children : [n]));
      return {
        document: {
          ...doc,
          nodes: [...doc.nodes.filter((n) => !targetIds.has(n.id)), ...children],
        },
        selection: children.map((c) => c.id),
        log: `ungroup ${children.length}`,
      };
    }
    case 'apply-data-set': {
      const name = String(step.params?.name ?? '');
      const set = doc.dataSets.find((d) => d.name === name) ?? doc.dataSets[0];
      if (!set) return { document: doc, selection, log: 'apply-data-set: none' };
      return { document: applyDataSet(doc, set), selection, log: `apply-data-set ${set.name}` };
    }
    case 'expand-graph': {
      // Ungroup graph artwork to plain editable objects (spec removed).
      const graphIds = new Set(doc.graphs.map((g) => g.nodeId));
      const nodes = doc.nodes.flatMap((n) =>
        graphIds.has(n.id) && n.kind === 'group' ? n.children : [n],
      );
      return { document: { ...doc, nodes, graphs: [] }, selection, log: 'expand-graph' };
    }
    default:
      return { document: doc, selection, log: `unknown op ${op}` };
  }
}

/** Play an action (all steps, or one step); stops halt playback. */
export function playAction(
  doc: VectorDocument,
  action: ActionDef,
  selection: string[] = [],
  stepIndex?: number,
): { document: VectorDocument; selection: string[]; log: string[]; stopped?: string } {
  const steps =
    stepIndex === undefined ? action.steps : action.steps.slice(stepIndex, stepIndex + 1);
  let current = doc;
  let currentSelection = selection;
  const log: string[] = [];
  for (const step of steps) {
    const result = runActionStep(current, step, currentSelection);
    current = result.document;
    currentSelection = result.selection;
    log.push(result.log);
    if (result.stopped)
      return { document: current, selection: currentSelection, log, stopped: result.stopped };
  }
  return { document: current, selection: currentSelection, log };
}

/** Action-set file (.aia equivalent): JSON with a version marker. */
export function exportActionSet(actions: ActionDef[], setName: string): string {
  return JSON.stringify(
    {
      format: 'dockflow-actions',
      version: 1,
      set: setName,
      actions: actions.filter((a) => a.set === setName),
    },
    null,
    2,
  );
}

export function importActionSet(text: string): ActionDef[] {
  const parsed = JSON.parse(text) as { format?: string; actions?: ActionDef[] };
  if (parsed.format !== 'dockflow-actions' || !Array.isArray(parsed.actions))
    throw new Error('Not a Dockflow action set (.aia equivalent JSON)');
  return parsed.actions.map((a) => ({ ...a, id: newId('action') }));
}

// ---------------------------------------------------------------- script

/**
 * Dockflow script API (parity §20): a sandboxed line language over the
 * document object model — no host access, no eval. One call per line:
 *   addRect(x, y, w, h, "#1971c2")   addEllipse(x, y, w, h, color)
 *   addText("Hello", x, y, size)     addLine(x1, y1, x2, y2, color)
 *   selectAll()  move(dx, dy)  recolor("#e03131")  opacity(0.5)
 *   duplicate(dx, dy)  deleteSelection()  log("message")
 *   repeat(n) { … } is written as `repeat n` … `end`.
 * ExtendScript files are reported as unsupported with this mapping.
 */
export function runScript(
  doc: VectorDocument,
  source: string,
): { document: VectorDocument; log: string[]; errors: string[] } {
  const log: string[] = [];
  const errors: string[] = [];
  let current = doc;
  let selection: string[] = [];
  const lines = source.split(/\r?\n/);
  const argList = (raw: string): (string | number)[] =>
    raw.split(',').map((part) => {
      const trimmed = part.trim();
      const quoted = /^"(.*)"$/.exec(trimmed) ?? /^'(.*)'$/.exec(trimmed);
      if (quoted) return quoted[1] ?? '';
      const num = Number(trimmed);
      return Number.isFinite(num) ? num : trimmed;
    });
  const runLine = (rawLine: string, lineNo: number) => {
    const line = rawLine.replace(/\/\/.*$/, '').trim();
    if (!line) return;
    const call = /^([A-Za-z]+)\((.*)\)$/.exec(line);
    if (!call) {
      errors.push(`Line ${lineNo}: cannot parse "${line}"`);
      return;
    }
    const [, fn, rawArgs = ''] = call;
    const args = rawArgs.trim() ? argList(rawArgs) : [];
    const num = (i: number, fallback = 0) =>
      typeof args[i] === 'number' ? (args[i] as number) : fallback;
    const str = (i: number, fallback = '') =>
      typeof args[i] === 'string' ? (args[i] as string) : fallback;
    const addNode = (node: VectorNode) => {
      current = { ...current, nodes: [...current.nodes, node] };
      selection = [node.id];
    };
    switch (fn) {
      case 'addRect':
      case 'addEllipse':
        addNode({
          kind: 'shape',
          id: newId('script'),
          name: fn === 'addRect' ? 'Rectangle' : 'Ellipse',
          shape: fn === 'addRect' ? 'rect' : 'ellipse',
          x: num(0),
          y: num(1),
          width: num(2, 100),
          height: num(3, 100),
          appearance: { items: [fillItem(solidPaint(str(4, '#1971c2')))], opacity: 1 },
          visible: true,
          locked: false,
        });
        break;
      case 'addText':
        addNode({
          kind: 'text',
          id: newId('script'),
          name: str(0, 'Text'),
          text: str(0, 'Text'),
          x: num(1),
          y: num(2),
          fontSize: num(3, 24),
          appearance: { items: [fillItem(solidPaint(str(4, '#1c1c1e')))], opacity: 1 },
          visible: true,
          locked: false,
        });
        break;
      case 'addLine':
        addNode({
          kind: 'path',
          id: newId('script'),
          name: 'Line',
          subpaths: [
            {
              closed: false,
              anchors: [{ point: { x: num(0), y: num(1) } }, { point: { x: num(2), y: num(3) } }],
            },
          ],
          appearance: {
            items: [strokeItem(solidPaint(str(4, '#1c1c1e')), num(5, 1.5))],
            opacity: 1,
          },
          visible: true,
          locked: false,
        });
        break;
      case 'selectAll': {
        const result = runActionStep(current, { type: 'op', op: 'select-all' }, selection);
        current = result.document;
        selection = result.selection;
        break;
      }
      case 'move':
      case 'duplicate':
      case 'recolor':
      case 'opacity':
      case 'deleteSelection': {
        const step: ActionStep =
          fn === 'move'
            ? { type: 'op', op: 'move', params: { dx: num(0), dy: num(1) } }
            : fn === 'duplicate'
              ? { type: 'op', op: 'duplicate', params: { dx: num(0, 16), dy: num(1, 16) } }
              : fn === 'recolor'
                ? { type: 'op', op: 'recolor-fill', params: { color: str(0, '#e03131') } }
                : fn === 'opacity'
                  ? { type: 'op', op: 'set-opacity', params: { opacity: num(0, 0.5) } }
                  : { type: 'op', op: 'delete' };
        const result = runActionStep(current, step, selection);
        current = result.document;
        selection = result.selection;
        log.push(result.log);
        break;
      }
      case 'log':
        log.push(str(0));
        break;
      default:
        errors.push(`Line ${lineNo}: unknown function ${fn}()`);
    }
  };
  let i = 0;
  while (i < lines.length) {
    const repeat = /^repeat\s+(\d+)\s*$/.exec((lines[i] ?? '').trim());
    if (repeat) {
      const times = Math.min(1000, Number(repeat[1]));
      const body: [string, number][] = [];
      i++;
      while (i < lines.length && (lines[i] ?? '').trim() !== 'end') {
        body.push([lines[i] ?? '', i + 1]);
        i++;
      }
      for (let t = 0; t < times; t++) for (const [line, no] of body) runLine(line, no);
      i++;
      continue;
    }
    runLine(lines[i] ?? '', i + 1);
    i++;
  }
  return { document: current, log, errors };
}

export { createGraph, parseGraphData, regenerateGraph, transposeGraphData };
