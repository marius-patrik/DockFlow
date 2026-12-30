import type { Board } from '@dockflow/plugin-pcb/functions/board';
import { boardOutline, componentHeight } from '@dockflow/plugin-pcb/functions/view3d';
import type { CadElectronicsComponent, CadElectronicsLink } from './cad-types';
import { electronicsHash } from './electronics-hash';

/** Snapshot a KiCad board into a link (3D push: components as bodies). */
export function linkFromBoard(board: Board, name: string): CadElectronicsLink {
  const outline = boardOutline(board);
  const components: CadElectronicsComponent[] = board.footprints.map((fp) => ({
    reference: fp.reference,
    value: fp.value,
    libId: fp.libId,
    x: fp.x,
    y: fp.y,
    angleDeg: fp.angle,
    side: fp.layer.startsWith('B.') ? 'bottom' : 'top',
    widthMm: Math.max(0.1, fp.courtyardWidth),
    heightMm: Math.max(0.1, fp.courtyardHeight),
    bodyHeightMm: componentHeight(fp.libId),
  }));
  const link: CadElectronicsLink = {
    id: `pcb-${Date.now().toString(36)}`,
    name,
    source: 'kicad-board',
    outline,
    thicknessMm: board.thickness,
    components,
    keepOuts: [],
    placement: { origin: [0, 0, 0], rotationDeg: 0 },
    enclosureClearanceMm: 1,
    linkedAt: new Date().toISOString(),
  };
  link.syncedHash = electronicsHash(link);
  return link;
}
