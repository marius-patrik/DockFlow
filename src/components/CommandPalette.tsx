import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CircleHelp,
  ClipboardList,
  Columns2,
  Database,
  History,
  Keyboard,
  MessageSquare,
  PanelBottom,
  PanelLeft,
  PictureInPicture2,
  Rows2,
  Save,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowUp,
  LogOut,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from '@/components/AnimatedIcon';
import { saveMirror } from '@/components/agent/api';
import { PANEL_ICONS } from '@/components/panel-icons';
import { ShortcutChips } from '@/components/ShortcutChips';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { toast } from '@/components/ui/toast';
import { signOut, useSession } from '@/lib/auth-client';
import { openBrowserTab } from '@/lib/browser-engine';
import { openClipboardManager } from '@/lib/clipboard';
import { FileTypeIcon } from '@/lib/file-icons';
import { buildHelpSearchIndex } from '@/lib/help-search/build-help-search-index';
import { searchHelpEntries } from '@/lib/help-search/search-help-entries';
import {
  bindingLabel,
  listCommands,
  resolveCommandId,
  runCommandById,
  useKeybindingsVersion,
} from '@/lib/keybindings';
import { labsFlagEnabled } from '@/lib/labs/labs-flag-enabled';
import {
  closeActivePanel,
  floatActivePanel,
  maximizeActivePanel,
  openPanel,
  PANEL_IDS,
  panelTitle,
  resetLayout,
  saveLayout,
  splitPanel,
  toggleSecondaryPanel,
  toggleSecondarySidebar,
} from '@/lib/layout';
import { setOmnibarPaletteOpen, useActiveOmnibarContribution } from '@/lib/omnibar';
import type { CommandArgument } from '@/lib/palette/command-argument';
import { commandArgumentError } from '@/lib/palette/command-argument-error';
import { fuzzyScore } from '@/lib/palette/fuzzy-score';
import { nextPaletteScope } from '@/lib/palette/next-palette-scope';
import { consumePendingPaletteQuery } from '@/lib/palette/palette-open-request';
import { PALETTE_SCOPES, type PaletteScope } from '@/lib/palette/palette-scope';
import { paletteScopeCounts } from '@/lib/palette/palette-scope-counts';
import { loadPaletteUsage, recordPaletteUse } from '@/lib/palette/palette-usage';
import { panelSearchAliases } from '@/lib/palette/panel-search-aliases';
import { rankPaletteItems } from '@/lib/palette/rank-palette-items';
import { scopeShowsGroup } from '@/lib/palette/scope-shows-group';
import { requestSettingsField } from '@/lib/palette/settings-field-request';
import { confirmSignOutIfDirty } from '@/lib/session/confirm-sign-out-if-dirty';
import { getSettingsValues, updateSettingsValues, useSetting } from '@/lib/settings';
import { SETTINGS_SCHEMA } from '@/lib/settings-schema';
import { settingSearchHaystack } from '@/lib/settings-search/setting-search-haystack';
import {
  allProfiles,
  ensureBuiltinProfile,
  parseProfileState,
  profileActivationPatch,
  profileChain,
} from '@/lib/theme-stack';
import { flattenToolbarActions, useActiveToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const openFile = useAppStore((state) => state.openFile);
  const requestDbTable = useAppStore((state) => state.requestDbTable);
  const activePanelId = useAppStore((state) => state.activePanelId);
  const contributions = useActiveToolbarContributions();
  const { t } = useTranslation();
  const omnibarContribution = useActiveOmnibarContribution();
  useKeybindingsVersion();
  const [input, setInput] = useState('');
  const profileState = parseProfileState(useSetting<unknown>('appearance.profileState'));
  const [debounced, setDebounced] = useState('');
  const [usage, setUsage] = useState(loadPaletteUsage);
  // Argument step (UX §2): a command declaring an argument collects
  // its value inline here instead of running blind.
  const [argumentStep, setArgumentStep] = useState<{
    commandId: string;
    label: string;
    spec: CommandArgument;
  } | null>(null);
  const [argumentError, setArgumentError] = useState<string | null>(null);
  // Scoped search chips (UX §2): narrow visible groups, Tab cycles.
  const [scope, setScope] = useState<PaletteScope>('all');
  useEffect(() => {
    if (open) setUsage(loadPaletteUsage());
  }, [open]);

  useEffect(() => {
    if (!open) {
      setInput('');
      setScope('all');
      setArgumentStep(null);
      setArgumentError(null);
    } else {
      // Palette open-with-query (tasks.run / show-all-symbols).
      const pending = consumePendingPaletteQuery();
      if (pending !== null) setInput(pending);
    }
  }, [open]);

  // The palette stays mounted after first open, so autoFocus alone is
  // not enough: explicitly take focus on every open, otherwise typing
  // leaks into the previously focused surface (terminal shell).
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      document.querySelector<HTMLInputElement>('[data-slot="command-input"]')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Cmd+K / omnibar click opens the palette in global mode; closing it
  // (Escape, select, backdrop) returns the omnibar to the panel input.
  useEffect(() => {
    setOmnibarPaletteOpen(open);
  }, [open]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(input.trim()), 250);
    return () => clearTimeout(timer);
  }, [input]);

  const fileSearch = useQuery({
    ...trpc.files.search.queryOptions({ query: debounced }),
    enabled: open && !argumentStep && Boolean(session) && debounced.length >= 2,
  });

  // Conversations scope (UX §2): search Agent conversations by title
  // from the same omnibar; selecting one opens it in the Agent panel.
  const conversationSearch = useQuery({
    ...trpc.chat.conversations.list.queryOptions(),
    enabled: open && !argumentStep && Boolean(session) && debounced.length >= 2,
  });

  // Tables scope (UX §2): search public-schema database tables from
  // the same omnibar; selecting one opens it in the Database panel.
  // Internal tables stay hidden server-side unless revealed.
  const tableSearch = useQuery({
    ...trpc.db.tables.queryOptions({ schema: 'public' }),
    enabled: open && !argumentStep && Boolean(session) && debounced.length >= 2,
  });

  // History scope (UX §2): search browser history by title/URL from
  // the same omnibar; selecting one reopens it in a Browser tab.
  // Server-side ilike narrows; palette ranking orders the preview.
  const historySearch = useQuery({
    ...trpc.browser.history.list.queryOptions({ query: debounced, limit: 50 }),
    enabled: open && !argumentStep && Boolean(session) && debounced.length >= 2,
  });

  const gitAction = (label: string) => ({
    onSuccess: async (data: { output: string }) => {
      toast.add({ title: label, description: data.output.trim() || 'Done' });
      await queryClient.invalidateQueries({
        predicate: (query) => Array.isArray(query.queryKey[0]) && query.queryKey[0][0] === 'git',
      });
    },
    onError: (error: { message: string }) =>
      toast.add({ title: `${label} failed`, description: error.message }),
  });
  const fetchRemote = useMutation(trpc.git.fetch.mutationOptions(gitAction('Fetched')));
  const pull = useMutation(trpc.git.pull.mutationOptions(gitAction('Pulled')));
  const push = useMutation(trpc.git.push.mutationOptions(gitAction('Pushed')));

  const run = (id: string, action: () => void) => {
    recordPaletteUse(id);
    onOpenChange(false);
    action();
  };

  // Argument step: no result list — a sentinel query matches nothing.
  const query = argumentStep ? '\u0000argument' : input.trim();
  // Fuzzy subsequence matching + frecency (UX phase 2): exact/prefix first,
  // word-boundary next; recent/frequent entries rise within their group.
  // Commands and panels still outrank file results (files render last).
  // Labs flag (§22): frecency ranking is experimental; off = pure fuzzy
  // (empty usage record into the shared ranker).
  const frecencyOn = labsFlagEnabled(getSettingsValues(), 'palette-frecency');
  const matches = (label: string) => fuzzyScore(query, label) !== null;
  const byScore = <T,>(items: T[], idOf: (item: T) => string, labelOf: (item: T) => string) =>
    rankPaletteItems(items, query, frecencyOn ? usage : {}, idOf, labelOf);
  const profileItems = byScore(
    allProfiles(profileState),
    (profile) => `profile-${profile.manifest.id}`,
    (profile) => `Profile ${profile.manifest.label}`,
  );
  const panelItems = byScore(
    [...PANEL_IDS],
    (id) => `panel-${id}`,
    (id) => `Open ${panelTitle(id)} ${panelSearchAliases(id)}`,
  );
  const layoutActions = [
    {
      label: 'Edit shell layout',
      icon: Maximize2,
      action: () => useAppStore.getState().setShellEditMode(true),
    },
    { label: 'Split right', icon: Columns2, action: () => splitPanel('right') },
    { label: 'Split below', icon: Rows2, action: () => splitPanel('below') },
    { label: 'Float panel', icon: PictureInPicture2, action: floatActivePanel },
    { label: 'Maximize / restore panel', icon: Maximize2, action: maximizeActivePanel },
    { label: 'Close active panel', icon: X, action: closeActivePanel },
    { label: 'Toggle secondary panel', icon: PanelBottom, action: toggleSecondaryPanel },
    { label: 'Toggle secondary sidebar', icon: PanelLeft, action: toggleSecondarySidebar },
    { label: 'Clipboard history', icon: ClipboardList, action: openClipboardManager },
    {
      label: 'Keyboard shortcuts',
      icon: Keyboard,
      action: () => runCommandById('help.shortcuts'),
    },
    {
      label: 'Save layout',
      icon: Save,
      action: () => {
        saveLayout();
        toast.successCopy({ done: 'Layout saved', detail: 'Synced to your account' });
      },
    },
    {
      label: 'Reset layout (close all)',
      icon: RotateCcw,
      action: () => {
        resetLayout();
        toast.add({ title: 'Layout reset — workspace empty' });
      },
    },
  ];
  const layoutItems = byScore(
    layoutActions,
    (item) => `layout-${item.label}`,
    (item) => item.label,
  );

  const gitActions = session
    ? [
        { label: 'Git fetch', icon: RefreshCw, action: () => fetchRemote.mutate() },
        { label: 'Git pull', icon: ArrowDown, action: () => pull.mutate() },
        { label: 'Git push', icon: ArrowUp, action: () => push.mutate() },
      ]
    : [];
  const gitItems = byScore(
    gitActions,
    (item) => `git-${item.label}`,
    (item) => item.label,
  );

  const settingsItems =
    query && !argumentStep
      ? byScore(
          SETTINGS_SCHEMA.sections.flatMap((section) =>
            section.fields.map((field) => ({ section, field })),
          ),
          ({ field }) => `setting-${field.key}`,
          // Synonym haystack (phase 16): "dark"/"taskbar" find their setting.
          ({ section, field }) => settingSearchHaystack(field, section),
        ).slice(0, 8)
      : [];
  // Help search (UX phase 21, §16): shipped help content, indexed in
  // the active locale, offline and signed-out safe. Only for a query.
  const helpIndex = useMemo(() => buildHelpSearchIndex((key) => t(key)), [t]);
  const helpItems = argumentStep ? [] : searchHelpEntries(helpIndex, query);
  const fileResults = fileSearch.data?.results ?? [];
  const conversationItems =
    query && !argumentStep
      ? byScore(
          conversationSearch.data ?? [],
          (conversation) => `conversation-${conversation.id}`,
          (conversation) => conversation.title.trim() || 'Untitled conversation',
        ).slice(0, 8)
      : [];
  const tableItems =
    query && !argumentStep
      ? byScore(
          tableSearch.data?.tables ?? [],
          (table) => `table-public.${table.name}`,
          (table) => `public.${table.name}`,
        ).slice(0, 8)
      : [];
  const historyItems =
    query && !argumentStep
      ? byScore(
          historySearch.data ?? [],
          (entry) => `history-${entry.id}`,
          (entry) => `${entry.title} ${entry.url}`,
        ).slice(0, 8)
      : [];
  const panelActions = byScore(
    flattenToolbarActions(contributions).filter(({ action }) => !action.disabled),
    ({ action }) => `action-${action.id}`,
    ({ action, path }) => [...path, action.label].join(' '),
  );

  // Registry commands (canonical + aliases, e.g. VS Code ids) are
  // searchable by title, category and id; aliases whose target is not
  // currently registered are hidden rather than no-ops. Query-only so
  // the resting palette stays curated.
  const registeredIds = new Set(listCommands().map((command) => command.id));
  const commandItems =
    query && !argumentStep
      ? byScore(
          listCommands().filter(
            (command) =>
              command.handler &&
              !command.id.startsWith('panel.open.') &&
              (!command.aliasOf || registeredIds.has(resolveCommandId(command.id))),
          ),
          (command) => `command-${command.id}`,
          (command) => `${command.category} ${command.label} ${command.id}`,
        ).slice(0, 12)
      : [];

  const signOutVisible = Boolean(session && matches('Sign out'));
  const scopeCounts = paletteScopeCounts({
    'panel-actions': panelActions.length,
    commands: commandItems.length,
    panels: panelItems.length,
    layout: layoutItems.length,
    profiles: profileItems.length,
    git: gitItems.length,
    account: signOutVisible ? 1 : 0,
    settings: settingsItems.length,
    help: helpItems.length,
    files: fileResults.length,
    conversations: conversationItems.length,
    tables: tableItems.length,
    history: historyItems.length,
  });
  const shows = (group: Parameters<typeof scopeShowsGroup>[1]) => scopeShowsGroup(scope, group);

  const nothing =
    commandItems.length === 0 &&
    panelActions.length === 0 &&
    panelItems.length === 0 &&
    layoutItems.length === 0 &&
    gitItems.length === 0 &&
    settingsItems.length === 0 &&
    helpItems.length === 0 &&
    fileResults.length === 0 &&
    conversationItems.length === 0 &&
    tableItems.length === 0 &&
    historyItems.length === 0 &&
    profileItems.length === 0 &&
    !signOutVisible;

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      overlayClassName="supports-backdrop-filter:backdrop-blur-none"
      overlayStyle={{
        background: 'var(--omnibar-backdrop, var(--overlay))',
        backdropFilter: 'var(--omnibar-backdrop-filter, none)',
        WebkitBackdropFilter: 'var(--omnibar-backdrop-filter, none)',
      }}
    >
      <Command shouldFilter={false}>
        {omnibarContribution ? (
          <div className="flex items-center gap-1.5 px-2 pt-1.5 text-caption text-muted-foreground">
            <span className="flex h-5 items-center gap-1 rounded-full bg-accent px-1.5 font-medium text-accent-foreground">
              <Search className="size-3.5" />
              {t('omnibar.global', { defaultValue: 'Global' })}
            </span>
            <span>
              {omnibarContribution.contribution.modeLabel} ·{' '}
              {t('omnibar.escToReturn', { defaultValue: 'Esc to return' })}
            </span>
          </div>
        ) : null}
        {argumentStep ? (
          <div className="flex items-center gap-1.5 px-2 pt-1.5 text-caption text-muted-foreground">
            <span className="flex h-5 items-center gap-1 rounded-full bg-accent px-1.5 font-medium text-accent-foreground">
              {argumentStep.label}
            </span>
            <span>{argumentStep.spec.prompt} · Enter to run · Esc to go back</span>
          </div>
        ) : null}
        <CommandInput
          // autoFocus is load-bearing: without it focus stays in the
          // previously focused surface (e.g. xterm textarea) and the
          // typed query goes there — into the shell — instead.
          autoFocus
          value={input}
          onValueChange={(value) => {
            setInput(value);
            setArgumentError(null);
          }}
          onKeyDown={(event) => {
            if (!argumentStep && event.key === 'Tab') {
              event.preventDefault();
              setScope((current) => nextPaletteScope(current, event.shiftKey ? -1 : 1));
              return;
            }
            if (!argumentStep) return;
            if (event.key === 'Escape' || (event.key === 'Backspace' && input === '')) {
              event.preventDefault();
              event.stopPropagation();
              setArgumentStep(null);
              setArgumentError(null);
              setInput('');
            } else if (event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
              const error = commandArgumentError(argumentStep.spec, input);
              if (error) {
                setArgumentError(error);
              } else {
                const step = argumentStep;
                setArgumentStep(null);
                run(`command-${step.commandId}`, () => runCommandById(step.commandId, input));
              }
            }
          }}
          placeholder={
            argumentStep ? argumentStep.spec.placeholder : 'Search files, panels and commands…'
          }
        />
        {!argumentStep ? (
          <fieldset
            className="flex flex-wrap items-center gap-1 px-2 pt-1.5"
            aria-label={t('omnibar.scopeLabel', { defaultValue: 'Search scope' })}
          >
            {PALETTE_SCOPES.map((chip) => (
              <button
                key={chip}
                type="button"
                aria-pressed={scope === chip}
                onClick={() => {
                  setScope(chip);
                  document.querySelector<HTMLInputElement>('[data-slot="command-input"]')?.focus();
                }}
                className={
                  scope === chip
                    ? 'flex h-5 items-center gap-1 rounded-full bg-accent px-1.5 text-caption font-medium text-accent-foreground'
                    : 'flex h-5 items-center gap-1 rounded-full px-1.5 text-caption text-muted-foreground hover:bg-accent/60 hover:text-accent-foreground'
                }
              >
                {t(`omnibar.scope.${chip}`, { defaultValue: chip })}
                {query ? (
                  <span className="tabular-nums opacity-70">{scopeCounts[chip]}</span>
                ) : null}
              </button>
            ))}
            <span className="text-caption text-muted-foreground">
              {t('omnibar.scopeTabHint', { defaultValue: 'Tab to switch scope' })}
            </span>
          </fieldset>
        ) : null}
        {argumentError ? (
          <div className="px-3 pt-1 text-caption text-destructive" role="alert">
            {argumentError}
          </div>
        ) : null}
        <CommandList>
          {nothing && !argumentStep ? (
            <CommandEmpty>
              {session ? 'No results.' : 'No results. Sign in to search files.'}
            </CommandEmpty>
          ) : null}

          {shows('panel-actions') && panelActions.length > 0 ? (
            <CommandGroup heading={activePanelId ? panelTitle(activePanelId) : 'Panel'}>
              {panelActions.map(({ action, path }) => (
                <CommandItem
                  key={action.id}
                  value={`action-${action.id}`}
                  onSelect={() => run(`action-${action.id}`, () => action.onSelect?.())}
                >
                  {action.icon ? <action.icon /> : null}
                  <span className="min-w-0 flex-1 truncate">
                    {path.length > 0 ? `${path.join(' › ')} › ` : ''}
                    {action.label}
                  </span>
                  {bindingLabel(action.id) || action.shortcut ? (
                    <ShortcutChips label={bindingLabel(action.id) || action.shortcut || ''} />
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}

          {shows('commands') && commandItems.length > 0 ? (
            <CommandGroup heading="Commands">
              {commandItems.map((command) => (
                <CommandItem
                  key={command.id}
                  value={`command-${command.id}`}
                  onSelect={() => {
                    if (command.argument) {
                      setArgumentStep({
                        commandId: command.id,
                        label: command.label,
                        spec: command.argument,
                      });
                      setArgumentError(null);
                      setInput('');
                    } else {
                      run(`command-${command.id}`, () => runCommandById(command.id));
                    }
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {command.category}: {command.label}
                    {command.argument ? '…' : ''}
                  </span>
                  {bindingLabel(command.id) ? (
                    <ShortcutChips label={bindingLabel(command.id)} />
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}

          {shows('panels') && panelItems.length > 0 ? (
            <CommandGroup heading="Panels">
              {panelItems.map((id) => {
                const Icon = PANEL_ICONS[id];
                return (
                  <CommandItem
                    key={id}
                    value={`panel-${id}`}
                    onSelect={() => run(`panel-${id}`, () => openPanel(id))}
                  >
                    <Icon className="size-4" animateOnHover />
                    Open {panelTitle(id)}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ) : null}

          {shows('layout') && layoutItems.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Layout">
                {layoutItems.map((item) => (
                  <CommandItem
                    key={item.label}
                    value={`layout-${item.label}`}
                    onSelect={() => run(`layout-${item.label}`, item.action)}
                  >
                    <item.icon /> {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          {shows('profiles') && profileItems.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Profiles">
                {profileItems.map((profile) => (
                  <CommandItem
                    key={profile.manifest.id}
                    value={`profile-${profile.manifest.id}`}
                    onSelect={() =>
                      run(`profile-${profile.manifest.id}`, async () => {
                        await Promise.all(
                          profileChain(profileState, profile.manifest.id).map((entry) =>
                            ensureBuiltinProfile(entry.manifest.id),
                          ),
                        );
                        const patch = profileActivationPatch(
                          getSettingsValues(),
                          profileState,
                          profile.manifest.id,
                        );
                        if (patch) updateSettingsValues(patch);
                        toast.add({ title: `Profile: ${profile.manifest.label}` });
                      })
                    }
                  >
                    <Maximize2 /> Profile: {profile.manifest.label}
                    {profileState.activeProfileId === profile.manifest.id ? (
                      <span className="text-xs text-muted-foreground">active</span>
                    ) : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          {shows('git') && gitItems.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Git">
                {gitItems.map((item) => (
                  <CommandItem
                    key={item.label}
                    value={`git-${item.label}`}
                    onSelect={() => run(`git-${item.label}`, item.action)}
                  >
                    <item.icon /> {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          {shows('account') && signOutVisible ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Account">
                <CommandItem
                  value="sign-out"
                  onSelect={() =>
                    run('sign-out', () => {
                      void confirmSignOutIfDirty(useAppStore.getState().dirtyFiles, {
                        title: t('confirmDialog.signOutDirtyTitle'),
                        body: (count) => t('confirmDialog.signOutDirtyBody', { count }),
                        actionLabel: t('confirmDialog.signOutAnyway'),
                      }).then((ok) => {
                        if (ok) void signOut().then(() => queryClient.invalidateQueries());
                      });
                    })
                  }
                >
                  <LogOut /> Sign out
                </CommandItem>
              </CommandGroup>
            </>
          ) : null}
          {shows('settings') && settingsItems.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Preferences">
                {settingsItems.map(({ section, field }) => (
                  <CommandItem
                    key={field.key}
                    value={`setting-${field.key}`}
                    onSelect={() =>
                      run(`setting-${field.key}`, () => {
                        requestSettingsField({ sectionId: section.id, fieldKey: field.key });
                        openPanel('settings');
                      })
                    }
                  >
                    <span className="min-w-0 flex-1 truncate">{field.label}</span>
                    <span className="text-xs text-muted-foreground">{section.title}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}
          {shows('help') && helpItems.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading={t('help.searchGroup')}>
                {helpItems.map((entry) => (
                  <CommandItem
                    key={entry.id}
                    value={entry.id}
                    onSelect={() =>
                      run(entry.id, () => {
                        if (entry.section === 'shortcuts') runCommandById('help.shortcuts');
                        else
                          window.dispatchEvent(
                            new CustomEvent('dockflow:help', {
                              detail: { section: entry.section, panelId: entry.panelId },
                            }),
                          );
                      })
                    }
                  >
                    <CircleHelp />
                    <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {entry.section === 'shortcuts'
                        ? t('keyboardShortcuts')
                        : t(`help.section.${entry.section}`)}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}
          {shows('conversations') && conversationItems.length > 0 ? (
            <CommandGroup heading={t('omnibar.scope.conversations')}>
              {conversationItems.map((conversation) => (
                <CommandItem
                  key={conversation.id}
                  value={`conversation-${conversation.id}`}
                  onSelect={() =>
                    run(`conversation-${conversation.id}`, () => {
                      saveMirror({ selectedId: conversation.id });
                      openPanel('agent');
                    })
                  }
                >
                  <MessageSquare />
                  <span className="min-w-0 flex-1 truncate">
                    {conversation.title.trim() || t('launchpad.untitledChat')}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {Number.isNaN(Date.parse(conversation.updatedAt))
                      ? conversation.kind
                      : new Intl.DateTimeFormat(undefined, {
                          day: 'numeric',
                          month: 'short',
                        }).format(new Date(conversation.updatedAt))}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {shows('tables') && tableItems.length > 0 ? (
            <CommandGroup heading={t('omnibar.scope.tables')}>
              {tableItems.map((table) => (
                <CommandItem
                  key={table.name}
                  value={`table-public.${table.name}`}
                  onSelect={() =>
                    run(`table-public.${table.name}`, () => {
                      requestDbTable('public', table.name);
                      openPanel('data');
                    })
                  }
                >
                  <Database />
                  <span className="min-w-0 flex-1 truncate">public.{table.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    ~{table.rowEstimate.toLocaleString()}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {shows('history') && historyItems.length > 0 ? (
            <CommandGroup heading={t('omnibar.scope.history')}>
              {historyItems.map((entry) => (
                <CommandItem
                  key={entry.id}
                  value={`history-${entry.id}`}
                  onSelect={() =>
                    run(`history-${entry.id}`, () =>
                      openBrowserTab({ url: entry.url, title: entry.title || entry.url }),
                    )
                  }
                >
                  <History />
                  <span className="min-w-0 flex-1 truncate">{entry.title || entry.url}</span>
                  <span className="max-w-56 truncate text-xs text-muted-foreground">
                    {entry.url}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {shows('files') && fileResults.length > 0 ? (
            <CommandGroup heading="Files">
              {fileResults.map((result) => (
                <CommandItem
                  key={`${result.path}-${result.line ?? 'file'}-${result.preview}`}
                  value={`file-${result.path}-${result.line ?? ''}-${result.preview}`}
                  onSelect={() => run(`file-${result.path}`, () => openFile(result.path))}
                >
                  <FileTypeIcon name={result.path.split('/').pop() ?? result.path} />
                  <span className="min-w-0 flex-1 truncate">
                    {result.path}
                    {result.line ? `:${result.line}` : ''}
                  </span>
                  {result.preview ? (
                    <span className="max-w-56 truncate font-mono text-xs text-muted-foreground">
                      {result.preview}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
