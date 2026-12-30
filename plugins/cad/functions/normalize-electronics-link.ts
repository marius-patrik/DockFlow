import type { CadElectronicsKeepOut, CadElectronicsLink } from '../cad-types';
import type { Point } from './electronics';
import { clamp } from './electronics-clamp';

export function normalizeElectronicsLink(link: CadElectronicsLink): CadElectronicsLink {
  return {
    ...link,
    name: link.name.slice(0, 120) || 'PCB',
    thicknessMm: clamp(link.thicknessMm, 0.2, 10),
    enclosureClearanceMm: clamp(link.enclosureClearanceMm, 0, 50),
    outline: link.outline
      .slice(0, 2000)
      .map(([x, y]) => [clamp(x, -10000, 10000), clamp(y, -10000, 10000)] as Point),
    components: link.components.slice(0, 5000).map((c) => ({
      ...c,
      widthMm: clamp(c.widthMm, 0.05, 1000),
      heightMm: clamp(c.heightMm, 0.05, 1000),
      bodyHeightMm: clamp(c.bodyHeightMm, 0, 500),
      powerW: c.powerW === undefined ? undefined : clamp(c.powerW, 0, 10000),
    })),
    keepOuts: link.keepOuts.slice(0, 500).map((k: CadElectronicsKeepOut) => ({
      ...k,
      widthMm: clamp(k.widthMm, 0.1, 10000),
      heightMm: clamp(k.heightMm, 0.1, 10000),
      clearanceHeightMm: clamp(k.clearanceHeightMm, 0, 1000),
    })),
  };
}
