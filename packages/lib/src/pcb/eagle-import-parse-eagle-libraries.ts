import type { EagleLibrary, XmlNode } from '@dockflow/lib/pcb/eagle-import';
import { eagleFootprintDef } from '@dockflow/lib/pcb/eagle-import-eagle-footprint-def';
import { eagleSymbolDef } from '@dockflow/lib/pcb/eagle-import-eagle-symbol-def';
import { kid } from '@dockflow/lib/pcb/eagle-import-kid';
import { kids } from '@dockflow/lib/pcb/eagle-import-kids';
import { num } from '@dockflow/lib/pcb/eagle-import-num';
import type { ConversionReport } from '@dockflow/lib/pcb/import-export';

export function parseEagleLibraries(
  librariesNode: XmlNode | undefined,
  report: ConversionReport,
): Map<string, EagleLibrary> {
  const libraries = new Map<string, EagleLibrary>();
  for (const libraryNode of kids(librariesNode, 'library')) {
    const name = libraryNode.attrs.name ?? 'eagle';
    const library: EagleLibrary = {
      symbols: new Map(),
      footprints: new Map(),
      devicesets: new Map(),
    };
    for (const symbol of kids(kid(libraryNode, 'symbols'), 'symbol')) {
      const def = eagleSymbolDef(name, symbol, report);
      library.symbols.set(def.name, def);
    }
    for (const pkg of kids(kid(libraryNode, 'packages'), 'package')) {
      const def = eagleFootprintDef(name, pkg, report);
      library.footprints.set(pkg.attrs.name ?? '', def);
    }
    for (const deviceset of kids(kid(libraryNode, 'devicesets'), 'deviceset')) {
      const gates = new Map<string, { symbol: string; x: number; y: number }>();
      for (const gate of kids(kid(deviceset, 'gates'), 'gate')) {
        gates.set(gate.attrs.name ?? '', {
          symbol: gate.attrs.symbol ?? '',
          x: num(gate, 'x'),
          y: num(gate, 'y'),
        });
      }
      const devices = new Map<
        string,
        { packageName: string; connects: Array<{ gate: string; pin: string; pad: string }> }
      >();
      for (const device of kids(kid(deviceset, 'devices'), 'device')) {
        devices.set(device.attrs.name ?? '', {
          packageName: device.attrs.package ?? '',
          connects: kids(kid(device, 'connects'), 'connect').map((connect) => ({
            gate: connect.attrs.gate ?? '',
            pin: connect.attrs.pin ?? '',
            pad: connect.attrs.pad ?? '',
          })),
        });
      }
      library.devicesets.set(deviceset.attrs.name ?? '', {
        prefix: deviceset.attrs.prefix ?? 'U',
        gates,
        devices,
      });
    }
    libraries.set(name, library);
  }
  return libraries;
}
