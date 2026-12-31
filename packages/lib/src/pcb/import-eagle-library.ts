import type { XmlNode } from '@dockflow/lib/pcb/eagle-import';
import { kid } from '@dockflow/lib/pcb/eagle-import-kid';
import { parseEagleLibraries } from '@dockflow/lib/pcb/eagle-import-parse-eagle-libraries';
import type { FootprintDef } from '@dockflow/lib/pcb/footprint-file';
import type { ConversionReport } from '@dockflow/lib/pcb/import-export';
import { newReport } from '@dockflow/lib/pcb/new-report';
import { parseXml } from '@dockflow/lib/pcb/parse-xml';
import type { SymbolDef } from '@dockflow/lib/pcb/symbol-library';

/** Eagle `.lbr` library → symbol + footprint definitions. */
export function importEagleLibrary(text: string): {
  symbols: SymbolDef[];
  footprints: FootprintDef[];
  report: ConversionReport;
} {
  const report = newReport('Eagle library (.lbr)');
  const root = parseXml(text);
  const drawing = kid(root, 'drawing') ?? root;
  const libraryNode = kid(drawing, 'library');
  if (!libraryNode) throw new Error('Not an Eagle library (no <library> element)');
  // .lbr has the library directly under drawing; reuse the container parser.
  const container: XmlNode = {
    tag: 'libraries',
    attrs: {},
    text: '',
    children: [{ ...libraryNode, attrs: { name: libraryNode.attrs.name ?? 'eagle' } }],
  };
  const libraries = parseEagleLibraries(container, report);
  const symbols = [...libraries.values()].flatMap((library) => [...library.symbols.values()]);
  const footprints = [...libraries.values()].flatMap((library) => [...library.footprints.values()]);
  report.mapped.push(`${symbols.length} symbols`, `${footprints.length} footprints`);
  return { symbols, footprints, report };
}
