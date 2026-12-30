/**
 * Legacy KiCad library migration (slice 17, §11): EESchema `.lib`
 * symbols and Pcbnew `.mod` footprints converted to the current
 * model with unit conversion (mils / deci-mils → mm).
 */
/* ------------------------------------------------------------------ */
/* Legacy .lib / .mod migration                                        */
/* ------------------------------------------------------------------ */

export interface LegacyMigration {
  symbols: Array<{
    name: string;
    referencePrefix: string;
    description: string;
    footprint: string;
    datasheet: string;
    pins: Array<{ number: string; name: string; x: number; y: number; electricalType: string }>;
  }>;
  footprints: Array<{
    name: string;
    description: string;
    pads: Array<{
      number: string;
      x: number;
      y: number;
      width: number;
      height: number;
      drill: number;
      type: 'smd' | 'thru_hole';
    }>;
  }>;
  report: string[];
}

export const LEGACY_PIN_TYPES: Record<string, string> = {
  I: 'input',
  O: 'output',
  B: 'bidirectional',
  T: 'tri_state',
  P: 'passive',
  U: 'unspecified',
  W: 'power_in',
  w: 'power_out',
  C: 'open_collector',
  E: 'open_emitter',
  N: 'no_connect',
};

/** Legacy EESchema `.lib`: DEF/F0-F3/DRAW X-pin blocks, mils → mm. */
export function migrateLegacySymbolLibrary(text: string): LegacyMigration {
  const symbols: LegacyMigration['symbols'] = [];
  const report: string[] = [];
  let current: LegacyMigration['symbols'][number] | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('DEF ')) {
      const parts = line.split(/\s+/);
      current = {
        name: parts[1] ?? '',
        referencePrefix: parts[2] ?? 'U',
        description: '',
        footprint: '',
        datasheet: '',
        pins: [],
      };
      symbols.push(current);
    } else if (current && /^F[0-3]\s/.test(line)) {
      const match = line.match(/^F(\d)\s+"([^"]*)"/);
      if (match) {
        if (match[1] === '2') current.footprint = match[2] ?? '';
        if (match[1] === '3') current.datasheet = match[2] ?? '';
      }
    } else if (current && line.startsWith('D ')) {
      current.description = line.slice(2).trim();
    } else if (current && line.startsWith('X ')) {
      // X name number x y length orientation … electrical-type
      const parts = line.split(/\s+/);
      const mil = (value: string | undefined) => (Number(value) || 0) * 0.0254;
      current.pins.push({
        name: parts[1] ?? '~',
        number: parts[2] ?? '',
        x: mil(parts[3]),
        y: mil(parts[4]),
        electricalType: LEGACY_PIN_TYPES[parts[11] ?? ''] ?? 'passive',
      });
    } else if (line.startsWith('ENDDEF')) {
      current = null;
    }
  }
  report.push(`Migrated ${symbols.length} legacy symbol(s) from .lib (mils converted to mm)`);
  return { symbols, footprints: [], report };
}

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
