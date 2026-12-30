import { STOCK_IMAGES, type StockImage } from '@dockflow/plugin-slide/functions/slide-insert';
import { fold } from './slide-insert-fold';

export function searchStockImages(query: string, category = 'All'): StockImage[] {
  const q = fold(query.trim());
  return STOCK_IMAGES.filter(
    (img) =>
      (category === 'All' || img.category === category) &&
      (!q || fold(`${img.title} ${img.category} ${img.keywords}`).includes(q)),
  );
}
