import type { ConversionReport } from '@dockflow/lib/pcb/import-export';
import { newReport } from '@dockflow/lib/pcb/new-report';
import { emptySchematic, newUuid, type Schematic } from '@dockflow/lib/pcb/schematic';

/* ------------------------------------------------------------------ */
export function importGedaSchematic(text: string): {
  schematic: Schematic;
  report: ConversionReport;
} {
  const report = newReport('gEDA/Lepton schematic (.sch)');
  if (!/^v \d+/m.test(text)) throw new Error('Not a gEDA schematic (missing version line)');
  const schematic = emptySchematic();
  // gEDA units are mils, Y up.
  const mm = (value: string) => (Number(value) || 0) * 0.0254;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const fields = (lines[i] ?? '').trim().split(/\s+/);
    if (fields[0] === 'N' && fields.length >= 5) {
      schematic.wires.push({
        uuid: newUuid(),
        points: [
          [mm(fields[1] as string), -mm(fields[2] as string)],
          [mm(fields[3] as string), -mm(fields[4] as string)],
        ],
      });
    } else if (fields[0] === 'C' && fields.length >= 7) {
      const basename = fields[6] ?? 'symbol.sym';
      let reference = '?';
      let value = '';
      // Attribute block follows in { ... } with T text lines.
      for (let j = i + 1; j < Math.min(i + 30, lines.length); j += 1) {
        const attr = (lines[j] ?? '').match(/^(refdes|value)=(.+)$/);
        if (attr?.[1] === 'refdes') reference = attr[2] as string;
        if (attr?.[1] === 'value') value = attr[2] as string;
        if ((lines[j] ?? '').trim() === '}') break;
      }
      schematic.symbols.push({
        uuid: newUuid(),
        libId: `geda:${basename.replace(/\.sym$/, '')}`,
        reference,
        value,
        footprint: '',
        x: mm(fields[1] as string),
        y: -mm(fields[2] as string),
        angle: -(Number(fields[4]) || 0),
        ...(fields[5] === '1' ? { mirror: 'y' as const } : {}),
      });
      report.approximated.push(
        `${reference}: gEDA symbol ${basename} referenced by name (library geometry not embedded)`,
      );
    } else if (fields[0] === 'U') {
      report.dropped.push('bus segment');
    }
  }
  report.mapped.push(`${schematic.symbols.length} components`, `${schematic.wires.length} nets`);
  return { schematic, report };
}
