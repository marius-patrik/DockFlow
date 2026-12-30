import type { SymbolDef } from './symbol-library';

export const defFingerprint = (def: SymbolDef) =>
  JSON.stringify({
    referencePrefix: def.referencePrefix,
    description: def.description,
    keywords: def.keywords,
    footprint: def.footprint,
    datasheet: def.datasheet ?? '',
    pins: def.pins,
    graphics: def.graphics,
  });
