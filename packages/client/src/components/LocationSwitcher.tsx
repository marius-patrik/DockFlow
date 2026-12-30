import { FileTypeIcon } from '@dockflow/plugin-explorer/components/file-icons';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronsUpDown, Database, LayoutGrid, Workflow } from '@/components/AnimatedIcon';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import i18n from '@/i18n';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { FileTypeIcon } from '@/lib/file-type-icon';
import { openFileInEditor, openPanel, PANEL_IDS, panelTitle, pathFromPanelId } from '@/lib/layout';
import { resolveLocationSwitcherIconPosition } from '@/lib/location-switcher-icon-position';
import { formatCount } from '@/lib/number-format/format-count';
import { setOmnibarPanelContext } from '@/lib/set-omnibar-panel-context';
import { setOmnibarWorkspaceContext } from '@/lib/set-omnibar-workspace-context';
import { useTRPC } from '@/lib/trpc';
import { useOmnibarMode } from '@/lib/use-omnibar-mode';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';

interface LocalDiagram {
  key: string;
  name: string;
}

function localDiagrams(): LocalDiagram[] {
  try {
    const raw = readScopedMirror('dockflow-diagrams');
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { diagrams?: { key: string; name: string }[] };
    return (parsed.diagrams ?? []).map((d) => ({ key: d.key, name: d.name }));
  } catch (error) {
    ignoreCaughtError('read local diagrams', error, 'an unreadable diagram list reads as empty');
    return [];
  }
}

/**
 * Navigator select: switch to any panel, open/recent/project file, diagram,
 * or database table — and configure the omnibar context. Picking a location
 * puts the omnibar in panel context; picking Workspace puts it in Workspace
 * (global search) context. Searchable, grouped, current context as value.
 */
export function LocationSwitcher({ embedded = false }: { embedded?: boolean } = {}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const { data: session } = useSession();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const openFiles = useAppStore((state) => state.openFiles);
  const recentFiles = useAppStore((state) => state.recentFiles);
  const panelIds = useAppStore((state) => state.panelIds);
  const openFile = useAppStore((state) => state.openFile);
  const requestDiagram = useAppStore((state) => state.requestDiagram);
  const requestDbTable = useAppStore((state) => state.requestDbTable);
  const { workspaceContext } = useOmnibarMode();
  const iconPosition = resolveLocationSwitcherIconPosition(
    useSetting<string>('general.locationSwitcherIconPosition'),
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const fileSearch = useQuery({
    ...trpc.files.search.queryOptions({ query: debounced }),
    enabled: open && Boolean(session) && debounced.length >= 2,
  });
  const serverDiagrams = useQuery({
    queryKey: trpc.diagrams.list.queryKey(),
    // Page through every diagram (keyset cursor, database.md §22)
    // so the switcher is never capped at the first page.
    queryFn: () =>
      fetchAllDiagramPages((cursor) =>
        client.diagrams.list.query({ limit: 100, ...(cursor ? { cursor } : {}) }),
      ),
    enabled: open && Boolean(session),
  });
  const tables = useQuery({
    ...trpc.db.tables.queryOptions({ schema: 'public' }),
    enabled: open && Boolean(session),
  });

  const activeFile = pathFromPanelId(activePanelId);
  const currentLabel = workspaceContext
    ? t('workspace')
    : activeFile
      ? (activeFile.split('/').pop() ?? activeFile)
      : activePanelId
        ? panelTitle(activePanelId)
        : t('workspace');
  const CurrentIcon = workspaceContext
    ? LayoutGrid
    : activeFile
      ? null
      : activePanelId && (PANEL_IDS as readonly string[]).includes(activePanelId)
        ? PANEL_ICONS[activePanelId as keyof typeof PANEL_ICONS]
        : LayoutGrid;

  const diagrams = useMemo(() => {
    void [open]; // trigger only: `open` refreshes localStorage diagrams on each open
    const merged = new Map<string, LocalDiagram>();
    for (const d of localDiagrams()) merged.set(d.name, d);
    for (const d of serverDiagrams.data ?? []) {
      if (!merged.has(d.name)) merged.set(d.name, { key: `server:${d.id}`, name: d.name });
    }
    return [...merged.values()].slice(0, 10);
  }, [serverDiagrams.data, open]);

  const recent = recentFiles.filter((path) => !openFiles.includes(path)).slice(0, 10);
  const projectFiles = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const hit of fileSearch.data?.results ?? []) {
      if (seen.has(hit.path) || openFiles.includes(hit.path) || recent.includes(hit.path)) continue;
      seen.add(hit.path);
      out.push(hit.path);
      if (out.length >= 12) break;
    }
    return out;
  }, [fileSearch.data, openFiles, recent]);

  const go = (action: () => void) => {
    setOmnibarPanelContext();
    action();
    setOpen(false);
    setQuery('');
  };
  const goFile = (path: string) =>
    go(() => {
      openFile(path);
      openFileInEditor(path);
    });

  // The actual selection icon (current file/panel/workspace), placed
  // left of the label by default or right of it per
  // general.locationSwitcherIconPosition. No generic pin icon.
  const selectionIcon =
    activeFile && !workspaceContext ? (
      <FileTypeIcon name={activeFile} className="size-4 shrink-0" />
    ) : CurrentIcon ? (
      <CurrentIcon className="size-4 shrink-0" />
    ) : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className={
              embedded
                ? 'h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] max-w-40 gap-1.5 rounded-(--omnibar-chip-radius) px-1.5 font-normal'
                : 'h-7 max-w-56 gap-1.5 px-2 font-normal'
            }
          />
        }
      >
        {iconPosition === 'left' ? selectionIcon : null}
        <span className="truncate">{currentLabel}</span>
        {iconPosition === 'right' ? selectionIcon : null}
        {/* Chevron is decorative only — it never collapses anything. */}
        <ChevronsUpDown
          aria-hidden="true"
          data-decorative-chevron
          className="pointer-events-none size-3.5 shrink-0 text-muted-foreground"
        />
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Go to panel, file, diagram, table…"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList className="max-h-96">
            <CommandEmpty>Nothing found.</CommandEmpty>
            {t('workspace').toLowerCase().includes(debounced.toLowerCase()) ? (
              <CommandGroup heading={t('workspace')}>
                <CommandItem
                  value="workspace"
                  onSelect={() => {
                    setOmnibarWorkspaceContext();
                    setOpen(false);
                    setQuery('');
                  }}
                >
                  <LayoutGrid className="size-4" />
                  <span className="flex-1 truncate">{t('workspace')}</span>
                  {workspaceContext ? <span className="size-1.5 rounded-full bg-primary" /> : null}
                </CommandItem>
              </CommandGroup>
            ) : null}
            <CommandGroup heading={t('panels')}>
              {PANEL_IDS.filter((id) =>
                panelTitle(id).toLowerCase().includes(debounced.toLowerCase()),
              ).map((id) => {
                const Icon = PANEL_ICONS[id];
                return (
                  <CommandItem
                    key={id}
                    value={`panel ${id}`}
                    onSelect={() => go(() => openPanel(id))}
                  >
                    <Icon className="size-4" />
                    <span className="flex-1 truncate">{panelTitle(id)}</span>
                    {panelIds.includes(id) ? (
                      <span className="size-1.5 rounded-full bg-primary" />
                    ) : null}
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {openFiles.length > 0 ? (
              <CommandGroup heading={t('openFiles')}>
                {openFiles
                  .filter((path) => path.toLowerCase().includes(debounced.toLowerCase()))
                  .map((path) => (
                    <CommandItem key={path} value={`open ${path}`} onSelect={() => goFile(path)}>
                      {<FileTypeIcon name={path} className="size-4 shrink-0" />}
                      <span className="truncate">{path}</span>
                    </CommandItem>
                  ))}
              </CommandGroup>
            ) : null}
            {recent.length > 0 ? (
              <CommandGroup heading={t('recentFiles')}>
                {recent
                  .filter((path) => path.toLowerCase().includes(debounced.toLowerCase()))
                  .map((path) => (
                    <CommandItem key={path} value={`recent ${path}`} onSelect={() => goFile(path)}>
                      {<FileTypeIcon name={path} className="size-4 shrink-0" />}
                      <span className="truncate">{path}</span>
                    </CommandItem>
                  ))}
              </CommandGroup>
            ) : null}
            {projectFiles.length > 0 ? (
              <CommandGroup heading={t('projectFiles')}>
                {projectFiles.map((path) => (
                  <CommandItem key={path} value={`project ${path}`} onSelect={() => goFile(path)}>
                    {<FileTypeIcon name={path} className="size-4 shrink-0" />}
                    <span className="truncate">{path}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {diagrams.length > 0 ? (
              <CommandGroup heading={t('diagrams')}>
                {diagrams
                  .filter((d) => d.name.toLowerCase().includes(debounced.toLowerCase()))
                  .map((diagram) => (
                    <CommandItem
                      key={diagram.key}
                      value={`diagram ${diagram.name}`}
                      onSelect={() =>
                        go(() => {
                          requestDiagram(diagram.key, diagram.name);
                          openPanel('flow');
                        })
                      }
                    >
                      <Workflow className="size-4" />
                      <span className="truncate">{diagram.name}</span>
                    </CommandItem>
                  ))}
              </CommandGroup>
            ) : null}
            {(tables.data?.tables.length ?? 0) > 0 ? (
              <CommandGroup heading={t('databaseTables')}>
                {(tables.data?.tables ?? [])
                  .filter((table) => table.name.toLowerCase().includes(debounced.toLowerCase()))
                  .map((table) => (
                    <CommandItem
                      key={table.name}
                      value={`table ${table.name}`}
                      onSelect={() =>
                        go(() => {
                          requestDbTable('public', table.name);
                          openPanel('data');
                        })
                      }
                    >
                      <Database className="size-4" />
                      <span className="flex-1 truncate">public.{table.name}</span>
                      <span className="text-xs text-muted-foreground">
                        ~{formatCount(table.rowEstimate, i18n.language)}
                      </span>
                    </CommandItem>
                  ))}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
