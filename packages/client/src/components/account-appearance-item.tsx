import { Sparkles } from '@/components/AnimatedIcon';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { openPanel } from '@/lib/layout';
import { requestSettingsTab } from '@/lib/palette/settings-tab-request';

/**
 * Appearance item inside the account dropdown: opens the one Settings
 * app at its Appearance section. Without this entry (and the default
 * pin) appearance settings were reachable only by deep link / omnibar
 * search — with the default layout's sidebar collapsed completely
 * there was no visible way in.
 */
export function AccountAppearanceItem() {
  return (
    <DropdownMenuItem
      onClick={() => {
        requestSettingsTab('section:appearance');
        openPanel('settings');
      }}
    >
      <Sparkles className="size-4 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">Appearance</span>
    </DropdownMenuItem>
  );
}
