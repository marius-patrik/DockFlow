import { SLIDE_ICONS, type SlideIcon } from './part-01';

export function slideIcon(id: string): SlideIcon | null {
  return SLIDE_ICONS.find((i) => i.id === id) ?? null;
}
