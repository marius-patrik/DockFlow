import { SMARTART_LAYOUTS, type SmartArtLayout } from './smartart-model';

export function smartArtLayout(id: string): SmartArtLayout {
  return SMARTART_LAYOUTS.find((entry) => entry.id === id) ?? SMARTART_LAYOUTS[0]!;
}
