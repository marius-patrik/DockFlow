import { LEGACY_PIN_TYPES, type LegacyMigration } from './library-legacy';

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
