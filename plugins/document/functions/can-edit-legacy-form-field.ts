import { canEdit } from './can-edit';
import { isLegacyFormField } from './is-legacy-form-field';
import type { ProtectSettings } from './review';

export function canEditLegacyFormField(
  protect: ProtectSettings,
  instruction: string,
): { allowed: boolean; reason: string } {
  if (!isLegacyFormField(instruction)) return canEdit(protect, 'edit');
  return canEdit(protect, 'fill-form');
}
