import { type Board, emptyBoard } from '@dockflow/lib/pcb/board';
import type { ConversionReport } from '@dockflow/lib/pcb/import-export';
import { DXF_UNIT_MM, type DxfImportOptions } from '@dockflow/lib/pcb/interchange';
import { f3 } from '@dockflow/lib/pcb/interchange-f3';
import { newReport } from '@dockflow/lib/pcb/new-report';
import { newUuid } from '@dockflow/lib/pcb/schematic';

const dxfLayerMap = (name: string): string => {
  const upper = name.toUpperCase();
  if (upper.includes('EDGE') || upper.includes('OUTLINE') || upper.includes('BOARD'))
    return 'Edge.Cuts';
  if (upper.includes('SILK') && upper.includes('B')) return 'B.SilkS';
  if (upper.includes('SILK')) return 'F.SilkS';
  if (upper.includes('MASK')) return upper.includes('B') ? 'B.Mask' : 'F.Mask';
  if (upper.includes('COURTYARD') || upper.includes('CRTYD')) return 'F.CrtYd';
  if (upper.includes('FAB')) return 'F.Fab';
  if (upper === '0') return 'Dwgs.User';
  return 'Dwgs.User';
};

/** Parse DXF (ASCII) entities into board graphics with unit scaling. */
export function importDxf(
  text: string,
  options: DxfImportOptions = {},
): { board: Board; report: ConversionReport } {
  const report = newReport('DXF graphics');
  const lines = text.split(/\r?\n/);
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    pairs.push([(lines[i] as string).trim(), (lines[i + 1] as string).trim()]);
  }
  let unitMm = 1;
  for (let i = 0; i < pairs.length - 1; i += 1) {
    if (pairs[i]?.[1] === '$INSUNITS') {
      // value follows in a later group-70 pair
      for (let j = i + 1; j < Math.min(i + 4, pairs.length); j += 1) {
        if (pairs[j]?.[0] === '70') {
          unitMm = DXF_UNIT_MM[Number(pairs[j]?.[1])] ?? 1;
          break;
        }
      }
    }
  }
  const scale = unitMm * (options.scale ?? 1);
  const [ox, oy] = options.origin ?? [0, 0];
  const px = (x: number): number => ox + x * scale;
  const py = (y: number): number => oy - y * scale; // DXF Y-up → board Y-down
  const board = emptyBoard();
  let entity: { type: string; codes: Array<[string, string]> } | null = null;
  const flush = () => {
    if (!entity) return;
    const get = (code: string, occurrence = 0) =>
      entity?.codes.filter(([c]) => c === code)[occurrence]?.[1];
    const getNum = (code: string, occurrence = 0) => Number(get(code, occurrence)) || 0;
    const layer = options.layer ?? dxfLayerMap(get('8') ?? '0');
    const line = (x1: number, y1: number, x2: number, y2: number) =>
      board.graphics.push({
        uuid: newUuid(),
        kind: 'line',
        layer,
        start: [px(x1), py(y1)],
        end: [px(x2), py(y2)],
        width: 0.1,
      });
    if (entity.type === 'LINE') {
      line(getNum('10'), getNum('20'), getNum('11'), getNum('21'));
    } else if (entity.type === 'CIRCLE' || entity.type === 'ARC') {
      const cx = getNum('10');
      const cy = getNum('20');
      const r = getNum('40');
      if (entity.type === 'CIRCLE') {
        board.graphics.push({
          uuid: newUuid(),
          kind: 'circle',
          layer,
          start: [px(cx), py(cy)],
          end: [px(cx + r), py(cy)],
          width: 0.1,
        });
      } else {
        const startAngle = (getNum('50') * Math.PI) / 180;
        const endAngle = (getNum('51') * Math.PI) / 180;
        let sweep = endAngle - startAngle;
        if (sweep <= 0) sweep += Math.PI * 2;
        const steps = Math.max(4, Math.ceil((sweep / (Math.PI * 2)) * 64));
        for (let s = 0; s < steps; s += 1) {
          const a1 = startAngle + (sweep * s) / steps;
          const a2 = startAngle + (sweep * (s + 1)) / steps;
          line(
            cx + r * Math.cos(a1),
            cy + r * Math.sin(a1),
            cx + r * Math.cos(a2),
            cy + r * Math.sin(a2),
          );
        }
        report.approximated.push('ARC tessellated to line segments');
      }
    } else if (entity.type === 'LWPOLYLINE' || entity.type === 'POLYLINE') {
      const xs = entity.codes.filter(([c]) => c === '10').map(([, v]) => Number(v) || 0);
      const ys = entity.codes.filter(([c]) => c === '20').map(([, v]) => Number(v) || 0);
      const closed = (getNum('70') & 1) === 1;
      for (let s = 0; s + 1 < xs.length; s += 1) {
        line(xs[s] as number, ys[s] as number, xs[s + 1] as number, ys[s + 1] as number);
      }
      if (closed && xs.length > 2) {
        line(
          xs[xs.length - 1] as number,
          ys[ys.length - 1] as number,
          xs[0] as number,
          ys[0] as number,
        );
      }
    } else if (entity.type === 'TEXT' || entity.type === 'MTEXT') {
      const content = (get('1') ?? '').replace(/\\[A-Za-z][^;]*;/g, '');
      board.graphics.push({
        uuid: newUuid(),
        kind: 'text',
        layer,
        start: [px(getNum('10')), py(getNum('20'))],
        end: [px(getNum('10')), py(getNum('20'))],
        width: 0.15,
        text: content,
      });
    } else if (entity.type === 'SPLINE') {
      const xs = entity.codes.filter(([c]) => c === '10').map(([, v]) => Number(v) || 0);
      const ys = entity.codes.filter(([c]) => c === '20').map(([, v]) => Number(v) || 0);
      for (let s = 0; s + 1 < xs.length; s += 1) {
        line(xs[s] as number, ys[s] as number, xs[s + 1] as number, ys[s + 1] as number);
      }
      report.approximated.push('SPLINE control polygon imported as segments');
    } else if (entity.type !== 'VERTEX' && entity.type !== 'SEQEND') {
      report.dropped.push(`DXF entity ${entity.type}`);
    }
    entity = null;
  };
  let inEntities = false;
  for (let i = 0; i < pairs.length; i += 1) {
    const [code, value] = pairs[i] as [string, string];
    if (code === '2' && value === 'ENTITIES') inEntities = true;
    if (!inEntities) continue;
    if (code === '0') {
      flush();
      if (value === 'ENDSEC' || value === 'EOF') break;
      entity = { type: value, codes: [] };
    } else if (entity) {
      entity.codes.push([code, value]);
    }
  }
  flush();
  if (board.graphics.length === 0) throw new Error('No DXF entities imported');
  report.mapped.push(`${board.graphics.length} graphics`, `unit scale ${f3(scale)} mm/unit`);
  return { board, report };
}
