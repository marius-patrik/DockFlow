import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { type Conversation, loadMirror, saveMirror } from '@/components/agent/api';
import { FeatureTipLine } from '@/components/FeatureTipLine';
import { ImportMigrateCard } from '@/components/ImportMigrateCard';
import { OnboardingProfilePicker } from '@/components/OnboardingProfilePicker';
import { PANEL_ICONS } from '@/components/panel-icons';
import { SampleWorkspaceCard } from '@/components/SampleWorkspaceCard';
import { SetupChecklist } from '@/components/SetupChecklist';
import { ShortcutChips } from '@/components/ShortcutChips';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/auth-client';
import { resolveDelightEggs } from '@/lib/delight/resolve-delight-eggs';
import { resolveProfileEgg } from '@/lib/delight/resolve-profile-egg';
import { resolveSeasonalEgg } from '@/lib/delight/resolve-seasonal-egg';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { buildLaunchpad } from '@/lib/launchpad/build-launchpad';
import {
  openFileInEditor,
  openPanel,
  PANEL_IDS,
  type PanelId,
  panelTitle,
  useDockAreaState,
} from '@/lib/layout';
import { emptyHintVariant } from '@/lib/responsive/empty-hint-variant';
import { useSetting } from '@/lib/settings';
import { isShellRegionHidden } from '@/lib/shell-layout';
import { parseProfileState } from '@/lib/theme-stack';
import { useTRPC } from '@/lib/trpc';
import { welcomeExtrasVisible } from '@/lib/workbench-options/resolve-settings-batch4';
import { useAppStore } from '@/store/app-store';

/**
 * Empty main area (UX phase 12, docs/plans/ux-phase12.md): the tab bar
 * never disappears — an empty grid group stays (lib/layout
 * ensureMainGroup) and paints the card + header, so this is only the
 * centred content below that header, inset half --main-inset from the
 * main slot boundary on every side. The slot boundary moves with the
 * secondary area: when it is visible (expanded or collapsed strip) the
 * content stops half an inset short of it, so it stays centred in the
 * main card while the secondary has tabs. Pointer events pass through
 * (except interactive elements) so tab drags land on the grid.
 *
 * Two states, one surface: a user with nothing to resume gets the
 * welcome + setup checklist; a returning user gets the launchpad —
 * recent files, recent conversations and pinned apps as cards.
 */

function useBindingLabel(commandId: string): string {
  useKeybindingsVersion();
  return bindingLabel(commandId);
}

function fileName(path: string): string {
  return path.split('/').filter(Boolean).at(-1) ?? path;
}

function fileFolder(path: string): string {
  const parts = path.split('/').filter(Boolean);
  return parts.length > 1 ? parts.slice(0, -1).join('/') : '';
}

const cardClass =
  'pointer-events-auto flex min-w-0 flex-col items-start gap-0.5 rounded-lg border border-border bg-card px-3 py-2 text-left text-card-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-(length:--ring-width) focus-visible:outline-ring';

function SectionHeading({ children }: { children: string }) {
  return (
    <h2 className="text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
      {children}
    </h2>
  );
}

export function EmptyWorkspace({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t, i18n } = useTranslation();
  const paletteBinding = useBindingLabel('palette.open');
  const sidebarBinding = useBindingLabel('view.toggle-sidebar');
  const terminalBinding = useBindingLabel('view.toggle-secondary-panel');
  const zenBinding = useBindingLabel('view.toggle-zen');
  const location = useAppStore((state) => state.secondaryLocation);
  const sidebarVisible = useAppStore((state) => !isShellRegionHidden(state.shellLayout, 'sidebar'));
  const hintVariant = emptyHintVariant({
    surface: 'workspace',
    sidebarVisible,
    areaWidthPx: Number.POSITIVE_INFINITY,
  });
  const sidebarSide = useAppStore((state) => state.secondarySidebarSide);
  const recentFiles = useAppStore((state) => state.recentFiles);
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const { secondarySlotSize, secondarySidebarSlotSize } = useDockAreaState();
  const { data: session } = useSession();
  const trpc = useTRPC();
  const mirrorConversations = useMemo(() => loadMirror().conversations, []);
  const conversationsQuery = useQuery({
    ...trpc.agent.conversations.list.queryOptions(),
    enabled: Boolean(session),
    ...(mirrorConversations.length > 0 ? { placeholderData: mirrorConversations } : {}),
  });
  const walkthroughsOpenOnInstall =
    useSetting('workbench.welcomePage.walkthroughs.openOnInstall') !== false;
  const launchpad = buildLaunchpad({
    recentFiles,
    conversations: (conversationsQuery.data ?? mirrorConversations) as Conversation[],
    pinnedPanels,
    validPanelIds: PANEL_IDS,
  });
  const delightEggs = useSetting('general.delightEggs');
  const seasonalEgg = resolveDelightEggs(delightEggs, resolveSeasonalEgg(new Date()));
  // Profile egg shares the seasonal slot; the calendar wins (UX §14).
  const profileStateSetting = useSetting<unknown>('appearance.profileState');
  const profileEgg = seasonalEgg
    ? null
    : resolveDelightEggs(
        delightEggs,
        resolveProfileEgg(parseProfileState(profileStateSetting).activeProfileId),
      );
  const profileEggKey =
    profileEgg === 'vscode'
      ? 'launchpad.profileEggVscode'
      : profileEgg === 'claude'
        ? 'launchpad.profileEggClaude'
        : profileEgg === 'chatgpt'
          ? 'launchpad.profileEggChatgpt'
          : profileEgg === 'macos'
            ? 'launchpad.profileEggMacos'
            : profileEgg === 'windows'
              ? 'launchpad.profileEggWindows'
              : profileEgg === 'windows-xp'
                ? 'launchpad.profileEggWindowsXp'
                : profileEgg === 'zed'
                  ? 'launchpad.profileEggZed'
                  : 'launchpad.profileEggDockflow';
  const seasonalEggKey =
    seasonalEgg === 'new-year'
      ? 'launchpad.seasonalNewYear'
      : seasonalEgg === 'spring-equinox'
        ? 'launchpad.seasonalSpringEquinox'
        : seasonalEgg === 'midsummer'
          ? 'launchpad.seasonalMidsummer'
          : seasonalEgg === 'halloween'
            ? 'launchpad.seasonalHalloween'
            : 'launchpad.seasonalWinterSolstice';
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    day: 'numeric',
    month: 'short',
  });

  const halfInset = 'calc(var(--main-gap) / 2)';
  // Each side's inset stops half a gap short of whichever edge area
  // occupies it (panel and secondary sidebar never share a side).
  const sideInset = (side: 'top' | 'bottom' | 'left' | 'right') => {
    const slot =
      location === side ? secondarySlotSize : sidebarSide === side ? secondarySidebarSlotSize : 0;
    return slot > 0 ? `calc(${slot}px + var(--main-gap) / 2)` : halfInset;
  };
  const style: React.CSSProperties = {
    // Below the always-present empty-group tab bar (header height
    // includes its border, like EdgeAreaEmptyHint's content box).
    top: `calc(${sideInset('top')} + var(--tabbar-height))`,
    bottom: sideInset('bottom'),
    left: sideInset('left'),
    right: sideInset('right'),
  };

  const openConversation = (id: number) => {
    saveMirror({ selectedId: id });
    openPanel('agent');
  };

  return (
    <div
      className="pointer-events-none absolute z-10 flex flex-col items-center justify-center gap-2 overflow-hidden px-4 text-center text-(--main-foreground)"
      style={style}
      data-empty-workspace={launchpad.returning ? 'launchpad' : 'welcome'}
    >
      <div className="flex max-h-full min-h-0 w-full max-w-2xl flex-col items-center gap-2.5 overflow-y-auto py-3">
        <p className="text-xl font-semibold tracking-tight sm:text-2xl">
          {launchpad.returning ? t('launchpad.continueTitle') : t('launchpad.welcomeTitle')}
        </p>
        {seasonalEgg ? (
          <p className="text-sm text-muted-foreground" data-seasonal-egg={seasonalEgg}>
            {t(seasonalEggKey)}
          </p>
        ) : profileEgg ? (
          <p className="text-sm text-muted-foreground" data-profile-egg={profileEgg}>
            {t(profileEggKey)}
          </p>
        ) : null}
        {!launchpad.returning && (
          <p className="max-w-md text-sm leading-ui text-balance text-muted-foreground">
            {t('launchpad.welcomePitch')}
          </p>
        )}
        <div className="pointer-events-auto flex flex-wrap justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => openPanel('files')}>
            {t('launchpad.openFiles')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => openPanel('agent')}>
            {t('launchpad.startAgent')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => openPanel('document')}>
            {t('launchpad.newDocument')}
          </Button>
          <Button variant="outline" size="sm" onClick={onOpenPalette}>
            {t('launchpad.search')} <ShortcutChips label={paletteBinding} className="ml-1" />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground" data-empty-hint={hintVariant}>
          {t(hintVariant === 'sidebar' ? 'launchpad.hintSidebar' : 'launchpad.hintPalette')}
        </p>
        {launchpad.returning ? (
          <>
            <FeatureTipLine onOpenPalette={onOpenPalette} />
            <div className="flex w-full flex-col gap-4 pt-2">
              {launchpad.files.length > 0 && (
                <section className="flex flex-col gap-2">
                  <SectionHeading>{t('launchpad.recentFiles')}</SectionHeading>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {launchpad.files.map((path) => (
                      <Button
                        variant="outline"
                        size="default"
                        key={path}
                        type="button"
                        className={cardClass}
                        aria-label={path}
                        onClick={() => openFileInEditor(path, { permanent: true })}
                      >
                        <span className="w-full truncate text-sm font-medium">
                          {fileName(path)}
                        </span>
                        <span className="w-full truncate text-xs text-muted-foreground">
                          {fileFolder(path) || path}
                        </span>
                      </Button>
                    ))}
                  </div>
                </section>
              )}
              {launchpad.conversations.length > 0 && (
                <section className="flex flex-col gap-2">
                  <SectionHeading>{t('launchpad.recentConversations')}</SectionHeading>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {launchpad.conversations.map((conversation) => (
                      <Button
                        variant="outline"
                        size="default"
                        key={conversation.id}
                        type="button"
                        className={cardClass}
                        onClick={() => openConversation(conversation.id)}
                      >
                        <span className="w-full truncate text-sm font-medium">
                          {conversation.title.trim() ||
                            t(
                              conversation.kind === 'assistant'
                                ? 'launchpad.assistantAgent'
                                : 'launchpad.untitledAgent',
                            )}
                        </span>
                        <span className="w-full truncate text-xs text-muted-foreground">
                          {Number.isNaN(Date.parse(conversation.updatedAt))
                            ? ''
                            : dateFormat.format(new Date(conversation.updatedAt))}
                        </span>
                      </Button>
                    ))}
                  </div>
                </section>
              )}
              {launchpad.pinned.length > 0 && (
                <section className="flex flex-col gap-2">
                  <SectionHeading>{t('launchpad.pinnedApps')}</SectionHeading>
                  <div className="flex flex-wrap gap-2">
                    {launchpad.pinned.map((id) => {
                      const Icon = PANEL_ICONS[id as PanelId];
                      return (
                        <Button
                          variant="outline"
                          size="default"
                          key={id}
                          type="button"
                          className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-(length:--ring-width) focus-visible:outline-ring"
                          onClick={() => openPanel(id as PanelId)}
                        >
                          {Icon ? <Icon className="size-4" animateOnHover /> : null}
                          <span className="truncate">{panelTitle(id)}</span>
                        </Button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </>
        ) : welcomeExtrasVisible(walkthroughsOpenOnInstall, launchpad.returning) ? (
          <>
            <OnboardingProfilePicker />
            <SampleWorkspaceCard />
            <ImportMigrateCard />
            <SetupChecklist />
          </>
        ) : null}
      </div>
      <div
        data-empty-watermark
        className="grid shrink-0 grid-cols-[auto_auto] items-center gap-x-4 gap-y-1 text-left text-xs text-muted-foreground/70 [@media(max-height:900px)]:hidden"
      >
        <span>{t('launchpad.watermarkCommands')}</span>
        <ShortcutChips label={paletteBinding} />
        <span>{t('launchpad.watermarkFile')}</span>
        <ShortcutChips label={paletteBinding} />
        <span>{t('launchpad.watermarkTerminal')}</span>
        <ShortcutChips label={terminalBinding} />
        <span>{t('launchpad.watermarkSidebar')}</span>
        <ShortcutChips label={sidebarBinding} />
        <span>{t('launchpad.watermarkZen')}</span>
        <ShortcutChips label={zenBinding} />
      </div>
    </div>
  );
}
