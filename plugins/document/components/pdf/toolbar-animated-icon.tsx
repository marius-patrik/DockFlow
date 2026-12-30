import type { ComponentType } from 'react';
import type { RawIcon } from './animated-icon';
import { wrappedAnimatedIcon } from './wrapped-animated-icon';

/** Toolbar-contribution icon shape; parent hover via the shared wrapper. */
export function toolbarAnimatedIcon(icon: RawIcon): ComponentType<{ className?: string }> {
  return wrappedAnimatedIcon(icon);
}
