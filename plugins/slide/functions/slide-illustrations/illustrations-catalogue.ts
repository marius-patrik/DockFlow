import { ICON_CATEGORIES, SLIDE_ICONS, SMARTART_LAYOUTS } from './part-01';
import { CHART_TYPES } from './part-02';

export function illustrationsCatalogue() {
  return {
    icons: SLIDE_ICONS.map(({ id, title, category, keywords }) => ({
      id,
      title,
      category,
      keywords,
    })),
    iconCategories: ICON_CATEGORIES,
    smartArt: SMARTART_LAYOUTS,
    chartTypes: CHART_TYPES,
    models3d: {
      status: 'status-only',
      note: '3D Models from device/online is §17; no decoder added in this slice.',
    },
  };
}
