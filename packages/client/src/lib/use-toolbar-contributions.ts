import { useEffect, useId } from 'react';
import { listeners, registrations, type ToolbarContributions, toolbarState } from './toolbar';

function emit() {
  toolbarState.version += 1;
  for (const listener of listeners) listener();
}

function signatureOf(panelIds: string[], contributions: ToolbarContributions): string {
  return JSON.stringify({ panelIds, contributions }, (key, value: unknown) =>
    key === 'onSelect' || key === 'icon' ? undefined : value,
  );
}

/**
 * Register this component's toolbar contributions for a panel instance.
 * `panelId` is the Dockview panel id (e.g. 'git', 'data', 'editor:packages/client/src/App.tsx');
 * pass an array when one component serves several ids (legacy editor panel).
 */
export function useToolbarContributions(
  panelId: string | string[],
  contributions: ToolbarContributions,
) {
  const instanceKey = useId();
  const panelIds = Array.isArray(panelId) ? panelId : [panelId];
  const signature = signatureOf(panelIds, contributions);

  // Runs after every render: always store the latest closures, but only
  // notify subscribers when the visible structure actually changed.
  useEffect(() => {
    const existing = registrations.get(instanceKey);
    registrations.set(instanceKey, { panelIds, contributions, signature });
    if (!existing || existing.signature !== signature) emit();
  });

  useEffect(
    () => () => {
      if (registrations.delete(instanceKey)) emit();
    },
    [instanceKey],
  );
}
