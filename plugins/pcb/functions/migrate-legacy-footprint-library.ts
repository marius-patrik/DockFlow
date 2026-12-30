import type { LegacyMigration } from './library-legacy';

/** Legacy Pcbnew `.mod`: $MODULE/$PAD blocks, deci-mils → mm. */
export function migrateLegacyFootprintLibrary(text: string): LegacyMigration {
  const footprints: LegacyMigration['footprints'] = [];
  const report: string[] = [];
  let current: LegacyMigration['footprints'][number] | null = null;
  let pad: LegacyMigration['footprints'][number]['pads'][number] | null = null;
  const deciMil = (value: string | undefined) => ((Number(value) || 0) / 10) * 0.0254;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('$MODULE ')) {
      current = { name: line.slice(8).trim(), description: '', pads: [] };
      footprints.push(current);
    } else if (current && line.startsWith('Cd ')) {
      current.description = line.slice(3).trim();
    } else if (current && line === '$PAD') {
      pad = { number: '', x: 0, y: 0, width: 0, height: 0, drill: 0, type: 'smd' };
      current.pads.push(pad);
    } else if (pad && line.startsWith('Sh ')) {
      // Sh "number" shape width height …
      const match = line.match(/^Sh\s+"([^"]*)"\s+\S+\s+(\S+)\s+(\S+)/);
      if (match) {
        pad.number = match[1] ?? '';
        pad.width = deciMil(match[2]);
        pad.height = deciMil(match[3]);
      }
    } else if (pad && line.startsWith('Dr ')) {
      pad.drill = deciMil(line.split(/\s+/)[1]);
      if (pad.drill > 0) pad.type = 'thru_hole';
    } else if (pad && line.startsWith('Po ')) {
      const parts = line.split(/\s+/);
      pad.x = deciMil(parts[1]);
      pad.y = deciMil(parts[2]);
    } else if (line === '$EndPAD') {
      pad = null;
    } else if (line.startsWith('$EndMODULE')) {
      current = null;
    }
  }
  report.push(
    `Migrated ${footprints.length} legacy footprint(s) from .mod (deci-mils converted to mm)`,
  );
  return { symbols: [], footprints, report };
}
