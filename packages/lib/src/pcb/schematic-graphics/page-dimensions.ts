import {
  PAPER_SIZES_MM,
  type PageSetup,
} from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';

export function pageDimensions(setup: PageSetup): {
  width: number;
  height: number;
  printable: { x: number; y: number; width: number; height: number };
} {
  const [w, h] = PAPER_SIZES_MM[setup.paper] ?? PAPER_SIZES_MM.A4 ?? [0, 0];
  const width = setup.portrait ? h : w;
  const height = setup.portrait ? w : h;
  const m = setup.marginsMm;
  return { width, height, printable: { x: m, y: m, width: width - 2 * m, height: height - 2 * m } };
}
