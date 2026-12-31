import type { Subpath, Vec } from '../model';

/** Parse SVG path data (M/L/H/V/C/S/Q/T/Z, absolute + relative, arcs -> lines). */
export function parsePathData(d: string): Subpath[] {
  const tokens = d.match(/[MLHVCSTQZmlhvcstqzAa]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  const subpaths: Subpath[] = [];
  let current: Subpath | null = null;
  let pos: Vec = { x: 0, y: 0 };
  let start: Vec = { x: 0, y: 0 };
  let prevControl: Vec | null = null;
  let cmd = '';
  let i = 0;
  const read = () => Number.parseFloat(tokens[i++] ?? '0');
  const point = (relative: boolean): Vec => {
    const p = { x: read(), y: read() };
    return relative ? { x: pos.x + p.x, y: pos.y + p.y } : p;
  };
  const ensure = () => {
    if (!current) {
      current = { anchors: [{ point: { ...pos } }], closed: false };
      subpaths.push(current);
    }
    return current;
  };
  while (i < tokens.length) {
    const token = tokens[i];
    if (token !== undefined && /[A-Za-z]/.test(token)) {
      cmd = token;
      i++;
    }
    const relative = cmd === cmd.toLowerCase() && cmd !== 'Z' && cmd !== 'z';
    switch (cmd.toUpperCase()) {
      case 'M': {
        pos = point(relative);
        start = { ...pos };
        current = { anchors: [{ point: { ...pos } }], closed: false };
        subpaths.push(current);
        cmd = relative ? 'l' : 'L';
        break;
      }
      case 'L':
        pos = point(relative);
        ensure().anchors.push({ point: { ...pos } });
        break;
      case 'H': {
        const v = read();
        pos = { x: relative ? pos.x + v : v, y: pos.y };
        ensure().anchors.push({ point: { ...pos } });
        break;
      }
      case 'V': {
        const v = read();
        pos = { x: pos.x, y: relative ? pos.y + v : v };
        ensure().anchors.push({ point: { ...pos } });
        break;
      }
      case 'C': {
        const c1 = point(relative);
        const c2 = point(relative);
        const end = point(relative);
        const sp = ensure();
        const lastAnchor = sp.anchors[sp.anchors.length - 1];
        if (lastAnchor) lastAnchor.outHandle = c1;
        sp.anchors.push({ point: end, inHandle: c2 });
        prevControl = c2;
        pos = end;
        break;
      }
      case 'S': {
        const c2 = point(relative);
        const end = point(relative);
        const sp = ensure();
        const lastAnchor = sp.anchors[sp.anchors.length - 1];
        if (prevControl && lastAnchor) {
          lastAnchor.outHandle = {
            x: 2 * pos.x - prevControl.x,
            y: 2 * pos.y - prevControl.y,
          };
        }
        sp.anchors.push({ point: end, inHandle: c2 });
        prevControl = c2;
        pos = end;
        break;
      }
      case 'Q':
      case 'T': {
        const q: Vec =
          cmd.toUpperCase() === 'Q'
            ? point(relative)
            : prevControl
              ? { x: 2 * pos.x - prevControl.x, y: 2 * pos.y - prevControl.y }
              : { ...pos };
        const end = point(relative);
        const sp = ensure();
        const lastAnchor = sp.anchors[sp.anchors.length - 1];
        if (lastAnchor)
          lastAnchor.outHandle = {
            x: pos.x + (2 / 3) * (q.x - pos.x),
            y: pos.y + (2 / 3) * (q.y - pos.y),
          };
        sp.anchors.push({
          point: end,
          inHandle: { x: end.x + (2 / 3) * (q.x - end.x), y: end.y + (2 / 3) * (q.y - end.y) },
        });
        prevControl = q;
        pos = end;
        break;
      }
      case 'A': {
        read();
        read();
        read();
        read();
        read();
        pos = point(relative);
        ensure().anchors.push({ point: { ...pos } });
        break;
      }
      case 'Z':
        if (current) current.closed = true;
        pos = { ...start };
        current = null;
        break;
      default:
        i++;
    }
    if (!'CSQTcsqt'.includes(cmd)) prevControl = null;
  }
  return subpaths.filter((sp) => sp.anchors.length > 0);
}
