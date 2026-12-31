import type { XmlNode } from './eagle-import';
import { kid } from './eagle-import-kid';
import { parseEagleLibraries } from './eagle-import-parse-eagle-libraries';
import type { FootprintDef } from './footprint-file';
import type { ConversionReport } from './import-export';
import { newReport } from './new-report';
import { parseXml } from './parse-xml';
import type { SymbolDef } from './symbol-library';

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
