import { useTranslation } from 'react-i18next';
import { LayoutGrid } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { applyShellLayout } from '@/lib/apply-shell-layout';
import { toggleSecondaryPanel, toggleSecondarySidebar } from '@/lib/layout';
import { normalizePinnedPlacement } from '@/lib/pinned-placement';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import {
  isShellRegionHidden,
  type ShellRegionId,
  withShellRegionVisible,
} from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

/**
 * Layout controls (shell element `layout-controls`): the Customize
 * Layout menu — one general menu, usable by every profile, that
 * shows/hides and positions every workbench region through the same
 * customisation settings the Settings panel edits (sidebar position,
 * secondary panel/sidebar, pinned placement/activity bar, hidden
 * title/status bars). The VS Code profile places it in the title bar;
 * the default layout places it in the status bar.
 */
export function LayoutControls({ region }: { region: ShellRegionId }) {
  const { t } = useTranslation();
  const { toggleSidebar, state: sidebarState } = useSidebar();
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');
  const pinnedPlacement = normalizePinnedPlacement(useSetting<string>('general.pinnedPlacement'));
  const activityBarSide = useSetting<string>('general.activityBarSide');
  const secondaryPanelEnabled = useSetting<boolean>('general.secondaryPanelEnabled');
  const secondaryPanelLocation = useSetting<string>('general.secondaryPanelLocation');
  const secondarySidebarEnabled = useSetting<boolean>('general.secondarySidebarEnabled');
  const secondarySidebarSide = useSetting<string>('general.secondarySidebarSide');
  const secondaryOpen = useAppStore((state) => state.secondaryOpen);
  const secondarySidebarOpen = useAppStore((state) => state.secondarySidebarOpen);
  const shellLayout = useAppStore((state) => state.shellLayout);
  const setShellEditMode = useAppStore((state) => state.setShellEditMode);

  const setSetting = (key: string, value: string) => updateSettingsValues({ [key]: value });
  const sideItems = (
    <>
      <DropdownMenuRadioItem value="left">{t('layoutControls.left')}</DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="right">{t('layoutControls.right')}</DropdownMenuRadioItem>
    </>
  );
  const barItem = (bar: 'titlebar' | 'statusbar', label: string) => (
    <DropdownMenuCheckboxItem
      checked={!isShellRegionHidden(shellLayout, bar)}
      onCheckedChange={(checked) =>
        applyShellLayout(withShellRegionVisible(shellLayout, bar, checked))
      }
    >
      {label}
    </DropdownMenuCheckboxItem>
  );

  const menu = (
    <DropdownMenuContent align={region === 'sidebar' ? 'start' : 'end'} className="w-60">
      <DropdownMenuGroup>
        <DropdownMenuLabel>{t('layoutControls.customize')}</DropdownMenuLabel>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>{t('layoutControls.primarySidebar')}</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuCheckboxItem
              checked={sidebarState !== 'collapsed'}
              onCheckedChange={() => toggleSidebar()}
            >
              {t('layoutControls.primarySidebar')}
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={sidebarPosition === 'right' ? 'right' : 'left'}
              onValueChange={(value) => setSetting('appearance.sidebarPosition', value)}
            >
              {sideItems}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>{t('layoutControls.secondarySidebar')}</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuCheckboxItem
              checked={secondarySidebarOpen}
              disabled={secondarySidebarEnabled === false}
              onCheckedChange={() => toggleSecondarySidebar()}
            >
              {t('layoutControls.secondarySidebar')}
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={secondarySidebarSide === 'right' ? 'right' : 'left'}
              onValueChange={(value) => setSetting('general.secondarySidebarSide', value)}
            >
              {sideItems}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>{t('layoutControls.panel')}</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuCheckboxItem
              checked={secondaryOpen}
              disabled={secondaryPanelEnabled === false}
              onCheckedChange={() => toggleSecondaryPanel()}
            >
              {t('layoutControls.panel')}
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={secondaryPanelLocation ?? 'bottom'}
              onValueChange={(value) => setSetting('general.secondaryPanelLocation', value)}
            >
              <DropdownMenuRadioItem value="bottom">
                {t('layoutControls.bottom')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="right">
                {t('layoutControls.right')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="left">{t('layoutControls.left')}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="top">{t('layoutControls.top')}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>{t('layoutControls.activityBar')}</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              value={pinnedPlacement}
              onValueChange={(value) => setSetting('general.pinnedPlacement', value)}
            >
              <DropdownMenuRadioItem value="sidebar">
                {t('layoutControls.sidebar')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="activity-bar">
                {t('layoutControls.side')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="activity-bar-top">
                {t('layoutControls.top')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="activity-bar-bottom">
                {t('layoutControls.bottom')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dock-floating">
                {t('layoutControls.floatingDock')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="hidden">
                {t('layoutControls.hidden')}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={activityBarSide === 'right' ? 'right' : 'left'}
              onValueChange={(value) => setSetting('general.activityBarSide', value)}
            >
              {sideItems}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {barItem('titlebar', t('layoutControls.titleBar'))}
        {barItem('statusbar', t('layoutControls.statusBar'))}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => setShellEditMode(true)}>
        {t('layoutControls.editShellLayout')}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  if (region === 'sidebar') {
    return (
      <DropdownMenu>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  className="h-7"
                  tooltip={t('layoutControls.customize')}
                  aria-label={t('layoutControls.customize')}
                />
              }
            >
              <LayoutGrid size={16} animateOnHover />
              <span>{t('layoutControls.customize')}</span>
            </DropdownMenuTrigger>
          </SidebarMenuItem>
        </SidebarMenu>
        {menu}
      </DropdownMenu>
    );
  }
  return (
    <DropdownMenu>
      <Tip content={t('layoutControls.customize')}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label={t('layoutControls.customize')}
            />
          }
        >
          <LayoutGrid className="size-4" />
        </DropdownMenuTrigger>
      </Tip>
      {menu}
    </DropdownMenu>
  );
}
