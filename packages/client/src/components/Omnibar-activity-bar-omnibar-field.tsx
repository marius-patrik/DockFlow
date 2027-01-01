import { useTranslation } from 'react-i18next';
import { Search } from '@/components/AnimatedIcon';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { openGlobalPalette } from '@/lib/open-global-palette';
import { useActiveOmnibarContribution } from '@/lib/use-active-omnibar-contribution';
import { useOmnibarMode } from '@/lib/use-omnibar-mode';
import { OmnibarBar } from './Omnibar-omnibar-bar';
import { usePaletteBinding } from './Omnibar-use-palette-binding';

export function ActivityBarOmnibarField({
  inSidebar = false,
  controlSize,
}: {
  inSidebar?: boolean;
  controlSize?: string | undefined;
}) {
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  const { state } = useSidebar();
  const active = useActiveOmnibarContribution();
  const { mode } = useOmnibarMode();
  if (inSidebar && state === 'collapsed') {
    // Icon-width sidebar: no room for an input, degrade to a button that
    // opens the palette (panel input returns when the sidebar expands).
    const Icon = mode === 'panel' ? (active?.contribution.icon ?? Search) : Search;
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            tooltip={`${mode === 'panel' ? (active?.contribution.placeholder ?? t('search')) : t('search')} (${binding})`}
            onClick={openGlobalPalette}
          >
            <Icon className="size-4" />
            <span className="flex-1 truncate">{t('search')}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return <OmnibarBar variant="activity-bar" controlSize={controlSize} />;
}
