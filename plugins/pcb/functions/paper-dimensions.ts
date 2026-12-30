import { PAPER_SIZES } from './library-files';

export function paperDimensions(paper: string, portrait = false): [number, number] {
  const size = PAPER_SIZES[paper] ?? PAPER_SIZES.A4 ?? [0, 0];
  return portrait ? [size[1], size[0]] : size;
}
