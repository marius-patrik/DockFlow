import { defaultPageSetup } from '../schematic-graphics';
import { defaultErcSettings } from './default-erc-settings';
import { newUuid } from './new-uuid';
import type { Schematic } from './schematic-types';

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
