import { welcomeExtrasVisible } from '@dockflow/lib/workbench-options/resolve-settings-batch4';
import {
  type Conversation,
  loadMirror,
  saveMirror,
} from '@dockflow/plugin-agent/components/agent/api';
import { useQuery } from '@tanstack/react-query';
import { Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FeatureTipLine } from '@/components/FeatureTipLine';
import { ImportMigrateCard } from '@/components/ImportMigrateCard';
import { OnboardingProfilePicker } from '@/components/OnboardingProfilePicker';
import { PANEL_ICONS } from '@/components/panel-icons';
import { SampleWorkspaceCard } from '@/components/SampleWorkspaceCard';
import { ShortcutChips } from '@/components/ShortcutChips';
import { SetupChecklist } from '@/components/setup-checklist';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/auth-client';
import { resolveDelightEggs } from '@/lib/delight/resolve-delight-eggs';
import { resolveProfileEgg } from '@/lib/delight/resolve-profile-egg';
import { resolveSeasonalEgg } from '@/lib/delight/resolve-seasonal-egg';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { buildLaunchpad } from '@/lib/launchpad/build-launchpad';
import { resolveWelcomeWatermarkHints } from '@/lib/launchpad/resolve-welcome-watermark-hints';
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
import { emptyWorkspaceReservesTabBarTop } from '@/lib/tab-bar-visibility/resolve-empty-workspace-top-reserve';
import { isShellRegionHidden } from '@/lib/shell-layout';
import { allProfiles, parseProfileState } from '@/lib/theme-stack';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * Empty main area (UX phase 12, .agents/plans/ux-phase12.md): an empty
 * grid group stays (lib/layout ensureMainGroup) and paints the card;
 * its header paints only while appearance.tabBarVisibility keeps it
 * (Windows/macOS profiles hide the empty tab bar), so this is the
 * centred content below that header when present, inset half
 * --main-inset from the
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
  'pointer-events-auto flex min-w-0 flex-col items-start gap-0.5 rounded-lg border border-border bg-card px-3 py-2 text-start text-card-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-(length:--ring-width) focus-visible:outline-ring';

function SectionHeading({ children }: { children: string }) {
  return (
    <h2 className="text-start text-xs font-medium tracking-wide text-muted-foreground uppercase">
      {children}
    </h2>
  );
}

export function EmptyWorkspace({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t, i18n } = useTranslation();
  const paletteBinding = useBindingLabel('palette.open');
  // Watermark hints prefer a profile-bound alias id over the
  // canonical command (VS Code keymap: mod+shift+p vs mod+p);
  // useBindingLabel above subscribes to binding changes.
  const watermarkHints = resolveWelcomeWatermarkHints(bindingLabel);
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
  const client = useTRPCClient();
  const mirrorConversations = useMemo(() => loadMirror().conversations, []);
  const conversationsQuery = useQuery({
    queryKey: trpc.agent.conversations.list.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.agent.conversations.list.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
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
  const profileState = parseProfileState(profileStateSetting);
  const profileEgg = seasonalEgg
    ? null
    : resolveDelightEggs(
        delightEggs,
        resolveProfileEgg(profileState.activeProfileId, allProfiles(profileState)),
      );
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
  const tabBarVisibility = useSetting<string>('appearance.tabBarVisibility');
  const tabBarPosition = useSetting<string>('appearance.tabBarPosition');
  const reservesTabBarTop = emptyWorkspaceReservesTabBarTop({
    tabBarVisibility,
    tabBarPosition,
  });
  const style: React.CSSProperties = {
    // Below the empty-group tab bar while it paints at the top
    // (header height includes its border, like EdgeAreaEmptyHint's
    // content box); no reserve when the bar is hidden or elsewhere.
    top: reservesTabBarTop
      ? `calc(${sideInset('top')} + var(--tabbar-height))`
      : sideInset('top'),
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
          <p className="text-sm text-muted-foreground" data-profile-egg={profileEgg.id}>
            {t(profileEgg.eggKey)}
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
            {t('launchpad.search')} <ShortcutChips label={paletteBinding} className="ms-1" />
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
        className="grid shrink-0 grid-cols-[auto_auto] items-center gap-x-4 gap-y-1 text-start text-xs text-muted-foreground/70 [@media(max-height:900px)]:hidden"
      >
        {watermarkHints.map((hint) => (
          <Fragment key={hint.labelKey}>
            <span>{t(hint.labelKey)}</span>
            <ShortcutChips label={hint.bindingLabel} />
          </Fragment>
        ))}
      </div>
    </div>
  );
}
