import { legacyKindOf } from './legacy-kind-of';
import { serializeFootprint } from './library-files';
import { migrateLegacyFootprintLibrary } from './migrate-legacy-footprint-library';
import { migrateLegacySymbolLibrary } from './migrate-legacy-symbol-library';
import type { LegacyMigrationEntry, ProjectFileText } from './project-lifecycle';
import { basename } from './project-lifecycle-basename';
import { serializeSymbolLibrary } from './serialize-symbol-library';
import type { PinElectricalType } from './symbol-library';

/**
 * Legacy project migration with report. Symbol/footprint libraries
 * convert through the real legacy parsers; legacy schematic/board/
 * project files are detected and routed with explicit guidance
 * (their geometry needs KiCad's own converter — never faked).
 */
export function planLegacyMigration(files: ProjectFileText[]): {
  entries: LegacyMigrationEntry[];
  converted: number;
  guidance: number;
} {
  const entries: LegacyMigrationEntry[] = [];
  for (const file of files) {
    const kind = legacyKindOf(file.path);
    if (!kind) continue;
    const stem = basename(file.path).replace(/\.[^.]+$/, '');
    if (kind === 'symbol-library') {
      const migration = migrateLegacySymbolLibrary(file.text);
      entries.push({
        path: file.path,
        kind,
        target: `${stem}.kicad_sym`,
        action: 'convert',
        notes: migration.report,
        text: serializeSymbolLibrary(
          migration.symbols.map((symbol) => ({
            libId: `${stem}:${symbol.name}`,
            name: symbol.name,
            referencePrefix: symbol.referencePrefix,
            description: symbol.description,
            keywords: '',
            footprint: symbol.footprint,
            graphics: [],
            pins: symbol.pins.map((pin) => ({
              ...pin,
              angle: 0,
              length: 2.54,
              electricalType: pin.electricalType as PinElectricalType,
            })),
          })),
        ),
      });
    } else if (kind === 'footprint-library') {
      const migration = migrateLegacyFootprintLibrary(file.text);
      const footprint = migration.footprints[0];
      entries.push({
        path: file.path,
        kind,
        target: `${stem}.pretty/${footprint?.name ?? stem}.kicad_mod`,
        action: 'convert',
        notes: migration.report,
        text: footprint
          ? serializeFootprint({
              name: footprint.name,
              layer: 'F.Cu',
              description: footprint.description,
              tags: '',
              attributes: [],
              graphics: [],
              models: [],
              preserved: [],
              pads: footprint.pads.map((pad) => ({
                number: pad.number,
                type: pad.type,
                shape: pad.drill > 0 ? 'circle' : 'rect',
                x: pad.x,
                y: pad.y,
                angle: 0,
                width: pad.width,
                height: pad.height,
                ...(pad.drill > 0 ? { drill: pad.drill } : {}),
                layers: pad.type === 'smd' ? ['F.Cu', 'F.Paste', 'F.Mask'] : ['*.Cu', '*.Mask'],
              })),
            })
          : undefined,
      });
    } else if (kind === 'doc') {
      entries.push({
        path: file.path,
        kind,
        target: null,
        action: 'guidance',
        notes: ['.dcm descriptions merge into the converted .kicad_sym symbol fields'],
      });
    } else {
      const target =
        kind === 'project'
          ? `${stem}.kicad_pro`
          : kind === 'schematic'
            ? `${stem}.kicad_sch`
            : `${stem}.kicad_pcb`;
      entries.push({
        path: file.path,
        kind,
        target,
        action: 'guidance',
        notes: [
          `legacy ${kind} geometry converts in KiCad itself (open + save as ${target}); ` +
            'Dockflow detects and inventories it, libraries convert natively',
        ],
      });
    }
  }
  return {
    entries,
    converted: entries.filter((entry) => entry.action === 'convert').length,
    guidance: entries.filter((entry) => entry.action === 'guidance').length,
  };
}
