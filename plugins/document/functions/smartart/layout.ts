import type { SmartArtCategory, SmartArtLayout } from './smartart-model';

export const layout = (id: string, category: SmartArtCategory): SmartArtLayout => ({
  id,
  category,
});
