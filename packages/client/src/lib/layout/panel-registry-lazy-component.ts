import { type ComponentType, lazy } from 'react';
import { lazyComponentCache, type PanelLoader } from './panel-registry';

/** The React.lazy component for a loader, created once per loader so its
 * identity (and loaded chunk) is stable across renders and panels. */
export function lazyComponent(loader: PanelLoader): ComponentType<Record<string, unknown>> {
  let component = lazyComponentCache.get(loader);
  if (!component) {
    component = lazy(loader as () => Promise<{ default: ComponentType<Record<string, unknown>> }>);
    lazyComponentCache.set(loader, component);
  }
  return component;
}
