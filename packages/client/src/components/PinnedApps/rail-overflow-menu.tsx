import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight } from '@/components/AnimatedIcon';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { openPanel, type PanelId, panelTitle, prefetchPanel } from '@/lib/layout';

/**
 * Overflow button + menu for general.railOverflow = menu: the pinned
 * tail that does not fit, with icon/title/badge/active state.
 */
export function RailOverflowMenu({
  overflow,
  activePanelId,
  panelIds,
  changedCount,
  githubUnreadCount,
  buttonSize,
  iconSize,
  horizontal,
  menuSide,
}: {
  overflow: PanelId[];
  activePanelId: string | null;
  panelIds: string[];
  changedCount: number;
  githubUnreadCount: number;
  buttonSize: number | string;
  iconSize: number;
  horizontal: boolean;
  menuSide: 'top' | 'right' | 'bottom' | 'left';
}) {
  const { t } = useTranslation();
  if (overflow.length === 0) return null;
  const label = t('launchpad.railOverflowMore', { defaultValue: 'More pinned apps' });
  const Chevron = horizontal ? ChevronRight : ChevronDown;
  return (
    <DropdownMenu>
      <Tip content={label} side={menuSide}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              type="button"
              data-rail-overflow-button=""
              aria-label={label}
              className="relative flex items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              style={
                {
                  '--square-button-size':
                    typeof buttonSize === 'number' ? `${buttonSize}px` : buttonSize,
                } as React.CSSProperties
              }
            >
              <Chevron size={iconSize} animateOnHover />
              <span className="absolute top-1 end-1 rounded-full bg-primary px-1 text-micro leading-badge text-primary-foreground">
                {overflow.length}
              </span>
            </Button>
          }
        />
      </Tip>
      <DropdownMenuContent side={menuSide} align="start" className="w-52">
        {overflow.map((id) => {
          const Icon = PANEL_ICONS[id];
          const badge = id === 'git' ? changedCount : id === 'github' ? githubUnreadCount : 0;
          const isActive = activePanelId === id;
          return (
            <DropdownMenuItem
              key={id}
              data-highlight-active={isActive || undefined}
              aria-checked={isActive}
              onClick={() => openPanel(id)}
              onMouseEnter={() => prefetchPanel(id)}
            >
              <Icon className="size-4" />
              <span className="flex-1">{panelTitle(id)}</span>
              {badge > 0 ? <span className="text-xs text-muted-foreground">{badge}</span> : null}
              {panelIds.includes(id) ? (
                <span
                  aria-hidden
                  className="size-1.5 rounded-full"
                  style={{ background: 'var(--dock-indicator-background, var(--primary))' }}
                />
              ) : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
