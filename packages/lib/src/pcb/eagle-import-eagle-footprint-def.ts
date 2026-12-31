import type { XmlNode } from '@dockflow/lib/pcb/eagle-import';
import { kid } from '@dockflow/lib/pcb/eagle-import-kid';
import { kids } from '@dockflow/lib/pcb/eagle-import-kids';
import { num } from '@dockflow/lib/pcb/eagle-import-num';
import type { FootprintDef } from '@dockflow/lib/pcb/footprint-file';
import type { ConversionReport } from '@dockflow/lib/pcb/import-export';
import { parseEagleRot } from '@dockflow/lib/pcb/parse-eagle-rot';

export function eagleFootprintDef(
  library: string,
  pkg: XmlNode,
  report: ConversionReport,
): FootprintDef {
  const pads: FootprintDef['pads'] = [];
  for (const smd of kids(pkg, 'smd')) {
    const layer = num(smd, 'layer', 1);
    const { angle } = parseEagleRot(smd.attrs.rot);
    pads.push({
      number: smd.attrs.name ?? '',
      type: 'smd',
      shape: 'rect',
      x: num(smd, 'x'),
      y: -num(smd, 'y'),
      angle: -angle,
      width: num(smd, 'dx', 1),
      height: num(smd, 'dy', 1),
      layers: layer === 16 ? ['B.Cu', 'B.Paste', 'B.Mask'] : ['F.Cu', 'F.Paste', 'F.Mask'],
    });
  }
  for (const pad of kids(pkg, 'pad')) {
    const drill = num(pad, 'drill', 0.8);
    const diameter = num(pad, 'diameter') || drill + 0.6;
    pads.push({
      number: pad.attrs.name ?? '',
      type: 'thru_hole',
      shape: pad.attrs.shape === 'square' ? 'rect' : 'circle',
      x: num(pad, 'x'),
      y: -num(pad, 'y'),
      angle: 0,
      width: diameter,
      height: diameter,
      drill,
      layers: ['*.Cu', '*.Mask'],
    });
  }
  const graphics: FootprintDef['graphics'] = [];
  for (const wire of kids(pkg, 'wire')) {
    const layer = num(wire, 'layer');
    const mapped =
      layer === 21 ? 'F.SilkS' : layer === 22 ? 'B.SilkS' : layer === 51 ? 'F.Fab' : null;
    if (!mapped) {
      report.dropped.push(`package wire on Eagle layer ${layer} (${pkg.attrs.name})`);
      continue;
    }
    graphics.push({
      kind: 'fp_line',
      layer: mapped,
      width: num(wire, 'width', 0.15),
      start: [num(wire, 'x1'), -num(wire, 'y1')],
      end: [num(wire, 'x2'), -num(wire, 'y2')],
    });
  }
  const xs = pads.map((pad) => Math.abs(pad.x) + pad.width / 2);
  const ys = pads.map((pad) => Math.abs(pad.y) + pad.height / 2);
  return {
    name: `${library}:${pkg.attrs.name ?? 'PKG'}`,
    layer: 'F.Cu',
    description: kid(pkg, 'description')?.text.trim() ?? '',
    tags: '',
    attributes: [pads.some((pad) => pad.type === 'smd') ? 'smd' : 'through_hole'],
    pads,
    graphics,
    models: [],
    courtyard: {
      width: Math.max(2, 2 * Math.max(0, ...xs) + 0.5),
      height: Math.max(2, 2 * Math.max(0, ...ys) + 0.5),
    },
    preserved: [],
  };
}
