import {
  type ActionStep,
  fillItem,
  newId,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from './model';
import { runActionStep } from './run-action-step';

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
