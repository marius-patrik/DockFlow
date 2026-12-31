import type { IconCategory, SlideIcon } from '@dockflow/lib/slide/slide-illustrations/part-01';

export const icon = (
  id: string,
  title: string,
  category: IconCategory,
  keywords: string,
  path: string,
): SlideIcon => ({ id, title, category, keywords, path });
