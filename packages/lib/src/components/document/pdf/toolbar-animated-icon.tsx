import type { RawIcon } from '@dockflow/lib/components/document/pdf/animated-icon';
import { wrappedAnimatedIcon } from '@dockflow/lib/components/document/pdf/wrapped-animated-icon';
import type { ComponentType } from 'react';

/** Toolbar-contribution icon shape; parent hover via the shared wrapper. */
export function toolbarAnimatedIcon(icon: RawIcon): ComponentType<{ className?: string }> {
  return wrappedAnimatedIcon(icon);
}
