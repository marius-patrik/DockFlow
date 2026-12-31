import { useEffect, useId } from 'react';
import { removeToolbarFocus } from './remove-toolbar-focus';
import type { ToolbarFocus } from './toolbar-focus';
import { upsertToolbarFocus } from './upsert-toolbar-focus';

/**
 * Register the focused target inside a panel. Call on every render with
 * fresh closures (or null when nothing is selected); structural changes
 * notify subscribers, closure-only changes swap silently.
 */
export function useToolbarFocus(focus: ToolbarFocus | null): void {
  const instanceKey = useId();
  useEffect(() => {
    upsertToolbarFocus(instanceKey, focus);
  });
  useEffect(() => () => removeToolbarFocus(instanceKey), [instanceKey]);
}
