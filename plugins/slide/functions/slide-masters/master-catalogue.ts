import { SLIDE_LAYOUTS } from '../slide-layouts';
import { PLACEHOLDER_TYPES } from './part-01';

export function masterCatalogue() {
  return {
    placeholderTypes: PLACEHOLDER_TYPES,
    builtInLayouts: SLIDE_LAYOUTS,
    backgroundStyles: Array.from({ length: 12 }, (_, i) => ({
      style: i + 1,
      label: `Background style ${i + 1}`,
    })),
    handoutPerPage: [1, 2, 3, 4, 6, 9],
  };
}
