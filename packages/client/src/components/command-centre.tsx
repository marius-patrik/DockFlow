import { useTranslation } from 'react-i18next';
import { ChevronRight, Search, Sparkles } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { openPanel, panelTitle } from '@/lib/layout';
import type { PanelId } from '@/lib/layout/panel-ids';
import { resolveLocationCrumbs } from '@/lib/location/resolve-location-crumbs';
import { openGlobalPalette } from '@/lib/open-global-palette';
import { useSetting } from '@/lib/use-setting';
import { activeFilePathFromPanelId } from '@/store/active-file-path-from-panel-id';
import { useAppStore } from '@/store/app-store';
import { usePaletteBinding } from './Omnibar-use-palette-binding';

/**
 * Command centre (general shell element, any profile): centred search box
 * showing where you are — workspace, then the active panel or the open
 * file's path (UX §2 breadcrumbs). Each crumb navigates on click
 * (workspace/search opens the palette, panel/folder/file focus their
 * surface); sparkle opens Agent. Styled from the omnibar theme vars.
 */
export function CommandCentre() {
  const { t } = useTranslation();
  // window.commandCenter: master switch over the placed element.
  const commandCenter = useSetting<boolean>('window.commandCenter') !== false;
  // agent.commandCenterEnabled: governs only the agent sparkle.
  const agentEnabled = useSetting<boolean>('chat.commandCenterEnabled') !== false;
  const binding = usePaletteBinding();
  const activeRepo = useAppStore((state) => state.activeRepo);
  const activePanelId = useAppStore((state) => state.activePanelId);
  const activeDatabaseTable = useAppStore((state) => state.activeDatabaseTable);
  const workspace = activeRepo.fullName ?? activeRepo.label;
  if (!commandCenter) return null;
  const crumbs = resolveLocationCrumbs({
    workspace,
    panelId: activePanelId,
    panelTitle: activePanelId ? panelTitle(activePanelId) : null,
    filePath: activeFilePathFromPanelId(activePanelId),
    databaseTable: activePanelId === 'data' ? activeDatabaseTable : null,
  });
  const searchLabel = t('commandCentre.search', {
    defaultValue: 'Search files and commands',
  });
  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-(--shell-spacing)">
      <nav
        aria-label={t('location.label', { defaultValue: 'Current location' })}
        data-location-breadcrumbs
        className="flex h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] w-full max-w-xl min-w-0 items-center justify-center gap-0.5 overflow-hidden rounded-(--omnibar-radius) border border-(--omnibar-border) bg-(--omnibar-background) px-2 text-sm text-muted-foreground"
      >
        <Tip content={searchLabel} shortcut={binding}>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            onClick={() => openGlobalPalette()}
            aria-label={searchLabel}
            className="flex shrink-0 items-center rounded-md p-1 hover:text-foreground"
          >
            <Search className="size-3.5" />
          </Button>
        </Tip>
        {crumbs.map((crumb, index) => (
          // overflow-hidden contains the crumb inside its allocated
          // flex width: the chevron is shrink-0, so a span squeezed
          // below chevron+padding would otherwise paint its button
          // over the neighbouring crumb (#1826).
          <span key={crumb.id} className="flex min-w-0 items-center gap-0.5 overflow-hidden">
            {index > 0 ? <ChevronRight className="size-3.5 shrink-0" aria-hidden /> : null}
            <Button
              variant="ghost"
              size="sm"
              type="button"
              aria-current={crumb.current ? 'page' : undefined}
              onClick={() => {
                if (crumb.target === 'palette') openGlobalPalette();
                else if (crumb.target) openPanel(crumb.target as PanelId);
              }}
              className={`min-w-0 shrink rounded-md px-1 py-0.5 hover:text-foreground ${
                crumb.current ? 'font-medium text-foreground' : ''
              }`}
            >
              {/* The label truncates in its own span: text directly in
                  the inline-flex button is an anonymous flex item that
                  clips mid-glyph with no ellipsis (#1826). */}
              <span className="min-w-0 truncate">{crumb.label}</span>
            </Button>
          </span>
        ))}
      </nav>
      {agentEnabled ? (
        <Tip content={t('agent', { defaultValue: 'Agent' })}>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            onClick={() => openPanel('agent')}
            aria-label={t('agent', { defaultValue: 'Agent' })}
            className="flex size-(--chrome-element-height) shrink-0 items-center justify-center rounded-(--radius) text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <Sparkles className="size-4" />
          </Button>
        </Tip>
      ) : null}
    </div>
  );
}
