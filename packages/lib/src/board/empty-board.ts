import { newUuid } from '../schematic';
import { type Board, DEFAULT_LAYERS } from './board-types';

export function emptyBoard(): Board {
  return {
    uuid: newUuid(),
    thickness: 1.6,
    layers: [...DEFAULT_LAYERS],
    nets: [{ id: 0, name: '' }],
    footprints: [],
    tracks: [],
    vias: [],
    zones: [],
    graphics: [],
    setup: { clearance: 0.2, trackWidth: 0.25, viaSize: 0.6, viaDrill: 0.3 },
    preserved: [],
  };
}
