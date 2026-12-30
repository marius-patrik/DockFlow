import { bgaRowLetter } from './bga-row-letter';
import { bodyGraphic } from './body-graphic';
import { editorPin } from './editor-pin';
import { finishSymbol } from './finish-symbol';
import { snapGrid } from './snap-grid';
import type { EditableSymbol, EditorPin, WizardOptions } from './symbol-editor-types';

export function wizardSymbol(options: WizardOptions): EditableSymbol {
  const library = options.library?.trim() || 'User';
  const pins: EditorPin[] = [];
  let halfWidth = 7.62;
  let halfHeight = 7.62;
  if (options.kind === 'bga') {
    const rows = Math.max(1, Math.min(64, options.rows ?? 8));
    const cols = Math.max(1, Math.min(64, options.cols ?? 8));
    halfHeight = snapGrid(((rows + 1) * 2.54) / 2);
    halfWidth = snapGrid(((cols + 1) * 2.54) / 2);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        pins.push(
          editorPin({
            number: `${bgaRowLetter(row)}${col + 1}`,
            name: `${bgaRowLetter(row)}${col + 1}`,
            x: -halfWidth - 2.54,
            y: halfHeight - 2.54 * (row + 1),
            angle: 180,
            length: 2.54,
            electricalType: 'passive',
          }),
        );
      }
    }
  } else if (options.kind === 'qfp') {
    const total = Math.max(4, Math.min(512, Math.floor((options.pinCount ?? 32) / 4) * 4));
    const perSide = total / 4;
    halfWidth = halfHeight = snapGrid(((perSide + 1) * 2.54) / 2);
    for (let index = 0; index < total; index++) {
      const side = Math.floor(index / perSide); // 0 left, 1 bottom, 2 right, 3 top (CCW)
      const row = index % perSide;
      const along = -halfHeight + 2.54 * (row + 1);
      const positions: Array<[number, number, number]> = [
        [-halfWidth - 2.54, -along, 180],
        [along, -halfHeight - 2.54, 270],
        [halfWidth + 2.54, along, 0],
        [-along, halfHeight + 2.54, 90],
      ];
      const [x, y, angle] = positions[side] as [number, number, number];
      pins.push(
        editorPin({
          number: String(index + 1),
          name: `P${index + 1}`,
          x,
          y,
          angle,
          length: 2.54,
          electricalType: 'passive',
        }),
      );
    }
  } else {
    const total = Math.max(2, Math.min(128, Math.floor((options.pinCount ?? 8) / 2) * 2));
    const perSide = total / 2;
    halfHeight = snapGrid(((perSide + 1) * 2.54) / 2);
    halfWidth = 5.08;
    for (let index = 0; index < total; index++) {
      const left = index < perSide;
      const row = left ? index : total - 1 - index; // DIP: right side numbers bottom-up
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
  }
  return finishSymbol({
    libId: `${library}:${options.name}`,
    name: options.name,
    referencePrefix: options.referencePrefix ?? 'U',
    description: `${options.kind.toUpperCase()} ${pins.length}-pin symbol`,
    keywords: options.kind,
    datasheet: '~',
    footprint: '',
    footprintFilters: [],
    unitCount: 1,
    pins,
    graphics: [bodyGraphic(halfWidth, halfHeight)],
  });
}
