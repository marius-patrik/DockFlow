import { defaultErcSettings } from '@dockflow/lib/pcb/schematic/default-erc-settings';
import { newUuid } from '@dockflow/lib/pcb/schematic/new-uuid';
import type { Schematic } from '@dockflow/lib/pcb/schematic/schematic-types';
import { defaultPageSetup } from '@dockflow/lib/pcb/schematic-graphics';

export function emptySchematic(): Schematic {
  return {
    uuid: newUuid(),
    paper: 'A4',
    symbols: [],
    wires: [],
    labels: [],
    junctions: [],
    noConnects: [],
    busEntries: [],
    busAliases: [],
    netColors: {},
    sheets: [],
    subsheets: {},
    embeddedSymbols: [],
    ercSettings: defaultErcSettings(),
    graphics: [],
    pageSetup: defaultPageSetup(),
    preserved: [],
  };
}
