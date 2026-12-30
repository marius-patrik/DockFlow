import type { PasteMode } from '@/lib/slide-clipboard';

export const MODE_LABELS: Record<PasteMode, string> = {
  'keep-source': 'Keep source formatting',
  'destination-theme': 'Use destination theme',
  picture: 'Picture',
  'unformatted-text': 'Unformatted text',
};
