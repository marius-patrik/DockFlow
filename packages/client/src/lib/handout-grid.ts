import { HANDOUT_GRIDS, type HandoutGrid, type HandoutPerPage } from './slide-print';

export function handoutGrid(perPage: HandoutPerPage): HandoutGrid {
  return HANDOUT_GRIDS[perPage];
}
