import { animatedIcon, type IconProps } from '@dockflow/lib/components/AnimatedIcon';
import { cache, type RawIcon } from '@dockflow/lib/components/document/pdf/animated-icon';
import type { ComponentType } from 'react';

export function wrappedAnimatedIcon(icon: RawIcon): ComponentType<IconProps> {
  let wrapped = cache.get(icon);
  if (!wrapped) {
    wrapped = animatedIcon(icon, icon.displayName ?? 'PdfIcon');
    cache.set(icon, wrapped);
  }
  return wrapped;
}
