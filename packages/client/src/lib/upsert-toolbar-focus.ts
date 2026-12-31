import { registrations, type ToolbarFocus } from './toolbar-focus';
import { emit } from './toolbar-focus-emit';

let seqCounter = 0;

function signatureOf(focus: ToolbarFocus): string {
  return JSON.stringify(focus, (key, value: unknown) =>
    key === 'onSelect' || key === 'icon' ? undefined : value,
  );
}

/**
 * Insert/replace one instance's focus registration. A new identity
 * (panelId + key) becomes the current target; re-registering the same
 * identity only refreshes closures. Exported for the smoke test; panels
 * use the hook.
 */
export function upsertToolbarFocus(instanceKey: string, focus: ToolbarFocus | null): void {
  if (!focus) {
    if (registrations.delete(instanceKey)) emit();
    return;
  }
  const signature = signatureOf(focus);
  const existing = registrations.get(instanceKey);
  const sameIdentity =
    existing !== undefined &&
    existing.focus.panelId === focus.panelId &&
    existing.focus.key === focus.key;
  seqCounter += sameIdentity ? 0 : 1;
  registrations.set(instanceKey, {
    focus,
    signature,
    seq: sameIdentity ? existing.seq : seqCounter,
  });
  if (!existing || existing.signature !== signature || !sameIdentity) emit();
}
