import { SLIDE_ICONS, type SlideIcon } from '@dockflow/lib/slide/slide-illustrations/part-01';

export function slideIcon(id: string): SlideIcon | null {
  return SLIDE_ICONS.find((i) => i.id === id) ?? null;
}
