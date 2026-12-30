import type { ActionDef } from './model';

/** Action-set file (.aia equivalent): JSON with a version marker. */
export function exportActionSet(actions: ActionDef[], setName: string): string {
  return JSON.stringify(
    {
      format: 'dockflow-actions',
      version: 1,
      set: setName,
      actions: actions.filter((a) => a.set === setName),
    },
    null,
    2,
  );
}
