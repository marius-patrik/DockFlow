import { useTranslation } from 'react-i18next';
import { Search } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { openGlobalPalette } from '@/lib/open-global-palette';
import { isShellElementPlaced } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';
import { ActivityBarOmnibarField } from './Omnibar-activity-bar-omnibar-field';
import { usePaletteBinding } from './Omnibar-use-palette-binding';

/**
 * Omnibar inside the pinned-apps surface (general customisation:
 * `general.omnibarLocation: 'activity-bar'`). Horizontal surfaces get
 * the search field (Windows taskbar search); the vertical activity
 * bar gets a search button opening the palette. If the shell layout
 * places an omnibar element explicitly, the layout wins.
 */
export function ActivityBarOmnibar({
  orientation = 'horizontal',
  inSidebar = false,
  controlSize,
  iconSize,
}: {
  orientation?: 'horizontal' | 'vertical';
  /** Pinned surface is the sidebar list: field spans its width. */
  inSidebar?: boolean;
  /** The bar's one control size (same value the apps/pinned buttons
   *  use, compact included) so search and apps are symmetrical. */
  controlSize?: string | undefined;
  iconSize?: number | undefined;
}) {
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  const location = useAppStore((state) => state.omnibarLocation);
  const omnibarPlaced = useAppStore(
    (state) => state.shellLayoutCustomized && isShellElementPlaced(state.shellLayout, 'omnibar'),
  );
  if (location !== 'activity-bar' || omnibarPlaced) return null;
  if (orientation === 'vertical') {
    return (
      <Tip content={`${t('search')} (${binding})`} side="right">
        <Button
          variant="ghost"
          size="default"
          type="button"
          aria-label={t('search')}
          onClick={openGlobalPalette}
          className="flex shrink-0 items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          style={{
            width: controlSize ?? 'var(--activitybar-button-size)',
            height: controlSize ?? 'var(--activitybar-button-size)',
          }}
        >
          <Search size={iconSize ?? 20} animateOnHover />
        </Button>
      </Tip>
    );
  }
  return (
    <div className={inSidebar ? 'w-full min-w-0' : 'w-56 min-w-0 shrink'}>
      <ActivityBarOmnibarField inSidebar={inSidebar} controlSize={controlSize} />
    </div>
  );
}
