import type { IconProps } from '@dockflow/lib/components/AnimatedIcon';
import { animatedIcon } from '@dockflow/lib/components/AnimatedIcon';
import type { ComponentType } from 'react';
import { cache, type RawIcon } from './animated-icon';

export function wrappedAnimatedIcon(icon: RawIcon): ComponentType<IconProps> {
  let wrapped = cache.get(icon);
  if (!wrapped) {
    wrapped = animatedIcon(icon, icon.displayName ?? 'PdfIcon');
    cache.set(icon, wrapped);
  }
  return wrapped;
}
