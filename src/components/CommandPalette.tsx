import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Columns2, PanelBottom, PictureInPicture2, Rows2, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { PANEL_ICONS } from '@/components/panel-icons';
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
import { openClipboardManager } from '@/lib/clipboard';
import { FileTypeIcon } from '@/lib/file-icons';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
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
} from '@/lib/layout';
import { setOmnibarPaletteOpen, useActiveOmnibarContribution } from '@/lib/omnibar';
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
  const activePanelId = useAppStore((state) => state.activePanelId);
  const contributions = useActiveToolbarContributions();
  const { t } = useTranslation();
  const omnibarContribution = useActiveOmnibarContribution();
  useKeybindingsVersion();
  const [input, setInput] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    if (!open) setInput('');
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
    enabled: open && Boolean(session) && debounced.length >= 2,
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

  const run = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  const query = input.trim().toLowerCase();
  const matches = (label: string) => !query || label.toLowerCase().includes(query);

  const panelItems = PANEL_IDS.filter((id) => matches(panelTitle(id)));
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
    { label: 'Clipboard history', icon: ClipboardList, action: openClipboardManager },
    {
      label: 'Save layout',
      icon: Save,
      action: () => {
        saveLayout();
        toast.add({ title: 'Layout saved', description: 'Synced to your account.' });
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
  ].filter((item) => matches(item.label));

  const gitActions = session
    ? [
        { label: 'Git fetch', icon: RefreshCw, action: () => fetchRemote.mutate() },
        { label: 'Git pull', icon: ArrowDown, action: () => pull.mutate() },
        { label: 'Git push', icon: ArrowUp, action: () => push.mutate() },
      ].filter((item) => matches(item.label))
    : [];

  const fileResults = fileSearch.data?.results ?? [];
  const panelActions = flattenToolbarActions(contributions).filter(
    ({ action, path }) => !action.disabled && matches([...path, action.label].join(' ')),
  );

  const nothing =
    panelActions.length === 0 &&
    panelItems.length === 0 &&
    layoutActions.length === 0 &&
    gitActions.length === 0 &&
    fileResults.length === 0 &&
    !(session && matches('Sign out'));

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
          <div className="flex items-center gap-1.5 px-2 pt-1.5 text-[11px] text-muted-foreground">
            <span className="flex h-5 items-center gap-1 rounded-full bg-accent px-1.5 font-medium text-accent-foreground">
              <Search size={12} />
              {t('omnibar.global', { defaultValue: 'Global' })}
            </span>
            <span>
              {omnibarContribution.contribution.modeLabel} ·{' '}
              {t('omnibar.escToReturn', { defaultValue: 'Esc to return' })}
            </span>
          </div>
        ) : null}
        <CommandInput
          value={input}
          onValueChange={setInput}
          placeholder="Search files, panels and commands…"
        />
        <CommandList>
          {nothing ? (
            <CommandEmpty>
              {session ? 'No results.' : 'No results. Sign in to search files.'}
            </CommandEmpty>
          ) : null}

          {fileResults.length > 0 ? (
            <CommandGroup heading="Files">
              {fileResults.map((result) => (
                <CommandItem
                  key={`${result.path}-${result.line ?? 'file'}-${result.preview}`}
                  value={`file-${result.path}-${result.line ?? ''}-${result.preview}`}
                  onSelect={() => run(() => openFile(result.path))}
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

          {panelActions.length > 0 ? (
            <CommandGroup heading={activePanelId ? panelTitle(activePanelId) : 'Panel'}>
              {panelActions.map(({ action, path }) => (
                <CommandItem
                  key={action.id}
                  value={`action-${action.id}`}
                  onSelect={() => run(() => action.onSelect?.())}
                >
                  {action.icon ? <action.icon /> : null}
                  <span className="min-w-0 flex-1 truncate">
                    {path.length > 0 ? `${path.join(' › ')} › ` : ''}
                    {action.label}
                  </span>
                  {bindingLabel(action.id) || action.shortcut ? (
                    <span className="text-xs text-muted-foreground">
                      {bindingLabel(action.id) || action.shortcut}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}

          {panelItems.length > 0 ? (
            <CommandGroup heading="Panels">
              {panelItems.map((id) => {
                const Icon = PANEL_ICONS[id];
                return (
                  <CommandItem
                    key={id}
                    value={`panel-${id}`}
                    onSelect={() => run(() => openPanel(id))}
                  >
                    <Icon size={16} animateOnHover />
                    Open {panelTitle(id)}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ) : null}

          {layoutActions.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Layout">
                {layoutActions.map((item) => (
                  <CommandItem
                    key={item.label}
                    value={`layout-${item.label}`}
                    onSelect={() => run(item.action)}
                  >
                    <item.icon /> {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          {gitActions.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Git">
                {gitActions.map((item) => (
                  <CommandItem
                    key={item.label}
                    value={`git-${item.label}`}
                    onSelect={() => run(item.action)}
                  >
                    <item.icon /> {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          {session && matches('Sign out') ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Account">
                <CommandItem
                  value="sign-out"
                  onSelect={() =>
                    run(() => {
                      void signOut().then(() => queryClient.invalidateQueries());
                    })
                  }
                >
                  <LogOut /> Sign out
                </CommandItem>
              </CommandGroup>
            </>
          ) : null}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
