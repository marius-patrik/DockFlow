import { canEdit } from './can-edit';
import type { ContentControl, ContentControlAction } from './content-controls';
import type { ProtectSettings } from './review';

export function canEditContentControl(
  protect: ProtectSettings,
  control: ContentControl,
  action: ContentControlAction,
  ancestors: ContentControl[] = [],
): { allowed: boolean; reason: string } {
  const chain = [control, ...ancestors];
  if (action === 'edit-value' && chain.some((node) => node.lockContent)) {
    return { allowed: false, reason: 'lock-content' };
  }
  if (action === 'delete' && chain.some((node) => node.lockDeletion || node.cannotDelete)) {
    return { allowed: false, reason: 'cannot-delete' };
  }
  if (action === 'edit-properties') {
    return protect.mode === 'none'
      ? { allowed: true, reason: 'unprotected' }
      : { allowed: false, reason: `blocked-by-${protect.mode}` };
  }
  return canEdit(protect, 'fill-form');
}
