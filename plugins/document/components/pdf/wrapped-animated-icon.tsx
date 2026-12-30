import type { ComponentType } from 'react';
import { animatedIcon, type IconProps } from '@/components/AnimatedIcon';
import { cache, type RawIcon } from './animated-icon';

export function wrappedAnimatedIcon(icon: RawIcon): ComponentType<IconProps> {
  let wrapped = cache.get(icon);
  if (!wrapped) {
    wrapped = animatedIcon(icon, icon.displayName ?? 'PdfIcon');
    cache.set(icon, wrapped);
  }
  return wrapped;
}
