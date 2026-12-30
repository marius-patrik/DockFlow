import { updateSettingsValues } from '@/lib/settings';

export function setPinnedPanels(next: string[]) {
  updateSettingsValues({ 'general.pinnedPanels': next });
}
