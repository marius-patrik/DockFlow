import { assignPinsToUnits } from './assign-pins-to-units';
import { bodyGraphic } from './body-graphic';
import { editorPin } from './editor-pin';
import { finishSymbol } from './finish-symbol';
import { snapGrid } from './snap-grid';
import type { CreateSymbolOptions, EditableSymbol, EditorPin } from './symbol-editor-types';

/** New symbol: pins split left/right of a body rectangle, on the 1.27 grid. */
export function createSymbol(options: CreateSymbolOptions): EditableSymbol {
  const pinCount = Math.max(0, Math.min(512, Math.floor(options.pinCount ?? 2)));
  const unitCount = Math.max(1, Math.min(64, Math.floor(options.unitCount ?? 1)));
  const perSide = Math.ceil(pinCount / 2);
  const halfHeight = snapGrid(((perSide + 1) * 2.54) / 2);
  const halfWidth = 5.08;
  const pins: EditorPin[] = [];
  for (let index = 0; index < pinCount; index++) {
    const left = index < perSide;
    const row = left ? index : index - perSide;
    pins.push(
      editorPin({
        number: String(index + 1),
        name: `P${index + 1}`,
        x: left ? -halfWidth - 2.54 : halfWidth + 2.54,
        y: halfHeight - 2.54 * (row + 1),
        angle: left ? 180 : 0,
        length: 2.54,
        electricalType: 'passive',
      }),
    );
  }
  const library = options.library?.trim() || 'User';
  return finishSymbol({
    libId: `${library}:${options.name}`,
    name: options.name,
    referencePrefix: options.referencePrefix ?? 'U',
    description: options.description ?? '',
    keywords: '',
    datasheet: '~',
    footprint: '',
    footprintFilters: [],
    unitCount,
    pins: assignPinsToUnits(pins, unitCount),
    graphics: [bodyGraphic(halfWidth, halfHeight)],
  });
}
