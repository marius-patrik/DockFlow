import { SMARTART_LAYOUTS, type SmartArtLayout } from './part-01';

export function smartArtLayout(id: string): SmartArtLayout | null {
  return SMARTART_LAYOUTS.find((l) => l.id === id) ?? null;
}
