import { fold, STOCK_VIDEO_CATEGORIES } from '@dockflow/plugin-slide/functions/slide-media';

export function searchStockVideos(query: string): { category: string; status: string }[] {
  const q = fold(query.trim());
  return STOCK_VIDEO_CATEGORIES.filter((c) => !q || fold(c).includes(q)).map((category) => ({
    category,
    status: 'Stock provider not connected — insert from device or online URL.',
  }));
}
