import { updateSettingsValues } from '@/lib/update-settings-values';

export function setPinnedPanels(next: string[]) {
  updateSettingsValues({ 'general.pinnedPanels': next });
}
