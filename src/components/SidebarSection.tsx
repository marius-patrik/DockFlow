import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Music2 } from 'lucide-react';
import {
  lazy,
  type ReactNode,
  Suspense,
  type UIEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderTree,
  GitBranch,
  Github,
  List,
  Search,
  X,
} from '@/components/AnimatedIcon';
import { FileTree } from '@/components/FileTree';
import type { GitHubTab } from '@/components/GitHubBrowser';
import { PanelError } from '@/components/PanelStates';
import { SearchView } from '@/components/SearchView';
import { Tip } from '@/components/Tip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { TestingView } from '@/components/vscode/TestingView';
import { useSession } from '@/lib/auth-client';
import { FileTypeIcon } from '@/lib/file-icons';
import { type GitDiffSelection, requestGitDiff } from '@/lib/git-diff-request';
import { useKeyCommand } from '@/lib/keybindings';
import { closePanelById, openPanel } from '@/lib/layout';
import { requestLineReveal, scanSymbols } from '@/lib/outline';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import { resolveSidebarSectionState } from '@/lib/sidebar-section-state/resolve-sidebar-section-state';
import {
  type SidebarSectionPatch,
  updateSidebarSectionState,
} from '@/lib/sidebar-section-state/update-sidebar-section-state';
import { useTRPC } from '@/lib/trpc';
import { useActiveFilePath, useAppStore } from '@/store/app-store';

// Non-default sidebar views lazy-load on first selection (perf budget:
// GitHubBrowser pulls the whole Repository component tree).
const GitHubBrowser = lazy(() =>
  import('@/components/GitHubBrowser').then((m) => ({ default: m.GitHubBrowser })),
);
const SourceControl = lazy(() =>
  import('@/components/SourceControl').then((m) => ({ default: m.SourceControl })),
);
const MusicSidebarSection = lazy(() =>
  import('@/components/music/music-sidebar-section').then((m) => ({
    default: m.MusicSidebarSection,
  })),
);

/**
 * Sidebar lower section: the old static "Files" group label is now a
 * dropdown switching the section view — Files / Source Control / GitHub /
 * Outline / Search / Music — persisted as general.sidebarSection (settings
 * record: localStorage + Postgres per account). Every view is the
 * compact density variant of the same component its tab uses
 * (FileTree, SourceControl, GitHubBrowser, WorkspaceSearchResults);
 * Outline reads the active editor file. The shell element id stays
 * 'file-tree', so shell layout + collapsed-rail hiding are unchanged:
 * collapsed, ShellLayout unmounts the element and index.css hides it —
 * no label remnants in the icon rail.
 */

export type SidebarSectionView =
  'files' | 'source-control' | 'github' | 'outline' | 'search' | 'music' | 'testing';

const VIEWS: Array<{
  id: SidebarSectionView;
  labelKey: string;
  label: string;
  icon: typeof FolderTree | typeof Music2;
}> = [
  { id: 'files', labelKey: 'files', label: 'Explorer', icon: FolderTree },
  { id: 'source-control', labelKey: 'sourceControl', label: 'Source Control', icon: GitBranch },
  { id: 'github', labelKey: 'github', label: 'Repository', icon: Github },
  { id: 'outline', labelKey: 'outline', label: 'Outline', icon: List },
  { id: 'search', labelKey: 'workspaceSearch', label: 'Search', icon: Search },
  { id: 'music', labelKey: 'music.title', label: 'Music', icon: Music2 },
  { id: 'testing', labelKey: 'testingView.title', label: 'Testing', icon: List },
];

function isView(value: unknown): value is SidebarSectionView {
  return VIEWS.some((view) => view.id === value);
}

export function SidebarSection() {
  const { t } = useTranslation();
  const stored = useSetting<string>('general.sidebarSection');
  const view: SidebarSectionView = isView(stored) ? stored : 'files';
  const active = VIEWS.find((entry) => entry.id === view) ?? VIEWS[0];
  const ActiveIcon = active.icon;

  // Per-view selection state lives here so switching views (or the
  // sidebar collapsing) does not lose it within the session.
  const [gitSelection, setGitSelection] = useState<GitDiffSelection | null>(null);
  const [githubRepo, setGithubRepo] = useState<string | null>(null);
  const [githubTab, setGithubTab] = useState<GitHubTab>('issues');

  const selectView = (next: SidebarSectionView) =>
    updateSettingsValues({ 'general.sidebarSection': next });
  const { state: sidebarState, setOpen } = useSidebar();

  // Show-view commands (palette/keybindings; VS Code workbench.view.*
  // aliases target these): switch the section and expand the sidebar.
  const showView = (next: SidebarSectionView) => () => {
    selectView(next);
    setOpen(true);
  };
  useKeyCommand({
    id: 'view.show-files',
    label: 'Show Explorer',
    category: 'View',
    defaultBinding: '',
    handler: showView('files'),
  });
  useKeyCommand({
    id: 'view.show-source-control',
    label: 'Show Source Control',
    category: 'View',
    defaultBinding: '',
    handler: showView('source-control'),
  });
  useKeyCommand({
    id: 'view.show-search',
    label: 'Show Search',
    category: 'View',
    defaultBinding: '',
    handler: showView('search'),
  });
  useKeyCommand({
    id: 'view.show-testing',
    label: 'Show Testing',
    category: 'View',
    defaultBinding: '',
    handler: showView('testing'),
  });
  useKeyCommand({
    id: 'view.show-github',
    label: 'Show Repository',
    category: 'View',
    defaultBinding: '',
    handler: showView('github'),
  });
  const activePanelId = useAppStore((state) => state.activePanelId);
  const explorerSections = {
    openEditors: useSetting<boolean>('general.explorerOpenEditors') === true,
    outline: useSetting<boolean>('general.explorerOutline') === true,
    timeline: useSetting<boolean>('general.explorerTimeline') === true,
  };

  // Section memory per workspace (UX §20 Shell): stacked-section
  // expansion and the view's scroll position survive view switches,
  // sidebar collapse and reload, keyed by the active workspace.
  const workspaceId = useAppStore((state) => state.activeRepo.id);
  const storedMemory = useSetting<unknown>('general.sidebarSectionState');
  const memory = resolveSidebarSectionState(storedMemory)[workspaceId];
  const memoryRef = useRef(storedMemory);
  memoryRef.current = storedMemory;
  const persistMemory = (patch: SidebarSectionPatch) => {
    const next = updateSidebarSectionState(memoryRef.current, workspaceId, patch);
    memoryRef.current = next;
    updateSettingsValues({ 'general.sidebarSectionState': next });
  };
  const toggleSection = (sectionId: string, open: boolean) =>
    persistMemory({ expanded: { [sectionId]: open } });

  // Scroll: capture the primary scrollable's position (debounced write,
  // flushed on view/workspace switch and unmount), restore it when the
  // view returns — async content gets a second attempt, and a user
  // scroll in between always wins over the restore.
  const contentRef = useRef<HTMLDivElement>(null);
  const pendingScroll = useRef<{ view: SidebarSectionView; top: number } | null>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userScrolled = useRef(false);
  const flushScroll = () => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = null;
    const pending = pendingScroll.current;
    pendingScroll.current = null;
    if (pending) persistMemory({ scroll: { [pending.view]: pending.top } });
  };
  const flushRef = useRef(flushScroll);
  flushRef.current = flushScroll;
  const savedScroll = memory?.scroll[view] ?? 0;
  const restoreKey = `${workspaceId}:${view}`;
  // Flush pending scroll when the view/workspace changes or unmounts.
  useEffect(() => {
    void restoreKey;
    return () => flushRef.current();
  }, [restoreKey]);
  useEffect(() => {
    userScrolled.current = false;
    if (!savedScroll || !restoreKey) return;
    const restore = () => {
      if (userScrolled.current || !contentRef.current) return;
      const candidates = contentRef.current.querySelectorAll<HTMLElement>(
        '[data-slot="scroll-area-viewport"], .overflow-y-auto, .overflow-auto',
      );
      let primary: HTMLElement | null = null;
      for (const candidate of candidates) {
        if (
          candidate.scrollHeight > candidate.clientHeight &&
          (!primary || candidate.scrollHeight > primary.scrollHeight)
        ) {
          primary = candidate;
        }
      }
      if (primary) primary.scrollTop = savedScroll;
    };
    const frame = requestAnimationFrame(restore);
    const retry = setTimeout(restore, 350);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(retry);
    };
  }, [restoreKey, savedScroll]);
  const captureScroll = (event: UIEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (typeof target.scrollTop !== 'number' || target === contentRef.current) return;
    userScrolled.current = true;
    pendingScroll.current = { view, top: target.scrollTop };
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => flushRef.current(), 800);
  };

  // Collapsed rail (audit UX 8): the section used to vanish entirely.
  // Show its view icon; clicking expands the sidebar back to the section.
  if (sidebarState === 'collapsed') {
    const label = t(active.labelKey, { defaultValue: active.label });
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton tooltip={`${label} — expand sidebar`} onClick={() => setOpen(true)}>
            <ActiveIcon />
            <span>{label}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  // No duplicate trees (audit UX 7): when the matching tab is the active
  // panel, the sidebar copy of the same unified component is redundant.
  const viewPanelId =
    view === 'files'
      ? 'files'
      : view === 'source-control'
        ? 'git'
        : view === 'github'
          ? 'github'
          : view === 'music'
            ? 'music'
            : null;
  const duplicatedInTab = viewPanelId !== null && activePanelId === viewPanelId;

  return (
    <SidebarGroup className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden p-0">
      <DropdownMenu>
        <Tip content={t('sidebarSection.switch', { defaultValue: 'Switch sidebar view' })}>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                aria-label={t('sidebarSection.switch', {
                  defaultValue: 'Switch sidebar view',
                })}
                data-sidebar-section-header=""
                className="flex h-(--sidebar-header-height,1.5rem) w-full min-w-0 shrink-0 items-center gap-1.5 rounded-md px-2 text-left text-(length:--sidebar-header-font-size,0.75rem) font-(--sidebar-header-font-weight,500) tracking-(--sidebar-header-letter-spacing,normal) [text-transform:var(--sidebar-header-transform,none)] text-sidebar-foreground/70 outline-hidden hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring data-popup-open:bg-accent data-popup-open:text-accent-foreground group-data-[collapsible=icon]:hidden"
              >
                <ActiveIcon className="size-3.5 shrink-0" />
                <span className="min-w-0 truncate">
                  {t(active.labelKey, { defaultValue: active.label })}
                </span>
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            }
          />
        </Tip>
        <DropdownMenuContent align="start" className="w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              {t('sidebarSection.label', { defaultValue: 'Sidebar view' })}
            </DropdownMenuLabel>
            {VIEWS.map((entry) => {
              const Icon = entry.icon;
              const isActive = entry.id === view;
              return (
                <DropdownMenuItem
                  key={entry.id}
                  data-highlight-active={isActive || undefined}
                  aria-checked={isActive}
                  className={cn(isActive && 'bg-accent text-accent-foreground')}
                  onClick={() => selectView(entry.id)}
                >
                  <Icon className="size-4" />
                  <span className="flex-1">{t(entry.labelKey, { defaultValue: entry.label })}</span>
                  {isActive ? <Check className="size-4" /> : null}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <SidebarGroupContent
        ref={contentRef}
        onScrollCapture={captureScroll}
        className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden"
      >
        {duplicatedInTab ? (
          <div className="flex flex-col items-start gap-1 px-2 py-2 text-xs text-muted-foreground">
            <ActiveIcon className="size-4" />
            <p>
              {t(active.labelKey, { defaultValue: active.label })} is open in the active tab. Switch
              the sidebar view above to use this space for something else.
            </p>
          </div>
        ) : view === 'files' ? (
          explorerSections.openEditors || explorerSections.outline || explorerSections.timeline ? (
            <ExplorerSections
              {...explorerSections}
              expanded={memory?.expanded ?? {}}
              onToggleSection={toggleSection}
            />
          ) : (
            <FileTree density="compact" />
          )
        ) : view === 'source-control' ? (
          <Suspense fallback={<Skeleton className="m-2 h-24" />}>
            <SourceControl
              density="compact"
              selected={gitSelection}
              onSelect={(selection) => {
                setGitSelection(selection);
                requestGitDiff(selection);
                openPanel('git');
              }}
            />
          </Suspense>
        ) : view === 'github' ? (
          <Suspense fallback={<Skeleton className="m-2 h-24" />}>
            <GitHubBrowser
              density="compact"
              selectedRepo={githubRepo}
              onSelectRepo={setGithubRepo}
              tab={githubTab}
              onTabChange={setGithubTab}
              onOpenPanel={() => openPanel('github')}
            />
          </Suspense>
        ) : view === 'outline' ? (
          <OutlineView />
        ) : view === 'testing' ? (
          <TestingView />
        ) : view === 'music' ? (
          <Suspense fallback={<Skeleton className="m-2 h-24" />}>
            <MusicSidebarSection />
          </Suspense>
        ) : (
          <SearchView />
        )}
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** Collapsible stacked section (Open Editors / Explorer / Outline / Timeline).
 * Expansion is controlled by the caller so it persists per workspace. */
function StackedSection({
  title,
  grow,
  open,
  onToggle,
  children,
}: {
  title: string;
  grow?: boolean;
  open: boolean;
  onToggle: (open: boolean) => void;
  children: ReactNode;
}) {
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <div
      className={cn(
        'flex min-h-0 w-full min-w-0 flex-col border-t border-sidebar-border first:border-t-0',
        grow && open ? 'flex-1' : 'shrink-0',
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onToggle(!open)}
        className="flex h-(--sidebar-header-height,1.5rem) w-full shrink-0 items-center gap-1 px-2 text-left text-(length:--sidebar-header-font-size,0.75rem) font-(--sidebar-header-font-weight,500) tracking-(--sidebar-header-letter-spacing,normal) [text-transform:var(--sidebar-header-transform,none)] text-sidebar-foreground/70 hover:bg-accent hover:text-accent-foreground"
      >
        <Chevron className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate">{title}</span>
      </button>
      {open ? <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div> : null}
    </div>
  );
}

function OpenEditorsView() {
  const { t } = useTranslation();
  const allOpenFiles = useAppStore((state) => state.openFiles);
  const visibleSetting = useSetting<number>('explorer.openEditorsVisible');
  const openFiles =
    typeof visibleSetting === 'number' && visibleSetting > 0
      ? allOpenFiles.slice(0, Math.round(visibleSetting))
      : allOpenFiles;
  const dirtyFiles = useAppStore((state) => state.dirtyFiles);
  const activeFile = useActiveFilePath();
  const openFile = useAppStore((state) => state.openFile);
  if (openFiles.length === 0) {
    return (
      <p className="px-2 py-1 text-xs text-muted-foreground">
        {t('explorer.noOpenEditors', { defaultValue: 'No open editors.' })}
      </p>
    );
  }
  return (
    <ScrollArea className="max-h-48 min-h-0">
      <div className="min-w-0 p-1">
        {openFiles.map((path) => (
          <div
            key={path}
            data-highlight-active={path === activeFile || undefined}
            className={cn(
              'group flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-sm hover:bg-accent',
              path === activeFile && 'bg-accent text-accent-foreground',
            )}
          >
            <button
              type="button"
              onClick={() => openFile(path)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              <FileTypeIcon name={path.split('/').pop() ?? path} />
              <span className="min-w-0 truncate">{path.split('/').pop()}</span>
              <span className="min-w-0 truncate text-caption text-muted-foreground">{path}</span>
            </button>
            {dirtyFiles[path] ? (
              <span className="size-2 shrink-0 rounded-full bg-current">
                <span className="sr-only">Unsaved changes</span>
              </span>
            ) : null}
            <Tip content={t('close', { defaultValue: 'Close' })}>
              <button
                type="button"
                aria-label={`Close ${path}`}
                onClick={() => closePanelById(`editor:${path}`)}
                data-view-header-actions=""
                className="shrink-0 rounded-sm p-0.5 opacity-0 hover:bg-accent group-hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </Tip>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}

function TimelineView() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const activeFile = useActiveFilePath();
  const log = useQuery({
    ...trpc.git.log.queryOptions({ limit: 30, path: activeFile ?? undefined }),
    enabled: Boolean(session) && Boolean(activeFile),
  });
  if (!activeFile) {
    return (
      <p className="px-2 py-1 text-xs text-muted-foreground">
        {t('explorer.timelineNoFile', { defaultValue: 'Open a file to see its timeline.' })}
      </p>
    );
  }
  if (log.isPending) return <Skeleton className="m-2 h-4 w-3/4" />;
  if (log.isError) return <PanelError title="Could not load timeline" error={log.error} />;
  if (!log.data?.commits.length) {
    return (
      <p className="px-2 py-1 text-xs text-muted-foreground">
        {t('explorer.timelineEmpty', { defaultValue: 'No commits for this file yet.' })}
      </p>
    );
  }
  return (
    <ScrollArea className="max-h-48 min-h-0">
      <div className="min-w-0 p-1">
        {log.data.commits.map((commit) => (
          <div
            key={commit.hash}
            className="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-sm hover:bg-accent"
          >
            <Clock className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{commit.message}</span>
            <span className="shrink-0 text-mini text-muted-foreground">
              {commit.shortHash} · {new Date(commit.date).toLocaleDateString()}
            </span>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}

/**
 * Stacked Explorer sections (general.explorer* settings, any profile):
 * Open Editors above the tree, Outline + Timeline below, each collapsible.
 */
function ExplorerSections({
  openEditors,
  outline,
  timeline,
  expanded,
  onToggleSection,
}: {
  openEditors: boolean;
  outline: boolean;
  timeline: boolean;
  expanded: Record<string, boolean>;
  onToggleSection: (sectionId: string, open: boolean) => void;
}) {
  const section = (sectionId: string) => ({
    open: expanded[sectionId] !== false,
    onToggle: (open: boolean) => onToggleSection(sectionId, open),
  });
  const { t } = useTranslation();
  // The sidebar view header above already says Explorer; the stacked
  // tree section is the workspace folder (VS Code shows the folder
  // name here), never a second Explorer header.
  const workspaceLabel = useAppStore((state) => state.activeRepo.label);
  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden">
      {openEditors ? (
        <StackedSection
          title={t('explorer.openEditors', { defaultValue: 'Open Editors' })}
          {...section('open-editors')}
        >
          <OpenEditorsView />
        </StackedSection>
      ) : null}
      <StackedSection title={workspaceLabel} grow {...section('explorer')}>
        <FileTree density="compact" />
      </StackedSection>
      {outline ? (
        <StackedSection title={t('outline', { defaultValue: 'Outline' })} {...section('outline')}>
          <div className="max-h-56 min-h-0 overflow-hidden">
            <OutlineView />
          </div>
        </StackedSection>
      ) : null}
      {timeline ? (
        <StackedSection
          title={t('explorer.timeline', { defaultValue: 'Timeline' })}
          {...section('timeline')}
        >
          <TimelineView />
        </StackedSection>
      ) : null}
    </div>
  );
}

/**
 * Symbols/headings of the active editor/document file (regex outline
 * shared with the Code omnibar). Clicking a symbol opens the file and
 * reveals its line. Tracks the active panel, so closing/switching tabs
 * updates or clears the outline.
 */
function OutlineView() {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const activeFile = useActiveFilePath();
  const openFile = useAppStore((state) => state.openFile);

  // Binary documents have no text outline (files.read would return
  // garbage); text/code/markdown files scan fine.
  const isBinary = /\.(pdf|docx?|xlsx?|pptx?|odt|png|jpe?g|gif|webp|zip|gz)$/i.test(
    activeFile ?? '',
  );
  const file = useQuery({
    ...trpc.files.read.queryOptions({ path: activeFile ?? '' }),
    enabled: Boolean(session) && Boolean(activeFile) && !isBinary,
  });
  const symbols = useMemo(() => (file.data ? scanSymbols(file.data.content) : []), [file.data]);

  if (!session) {
    return <p className="px-2 py-1 text-xs text-muted-foreground">Sign in for the outline.</p>;
  }
  if (!activeFile) {
    return (
      <p className="px-2 py-1 text-xs text-muted-foreground">
        No file is active. Open a file to see its outline.
      </p>
    );
  }
  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
      <p className="flex min-w-0 shrink-0 items-center gap-1.5 px-2 pt-1 text-xs text-muted-foreground">
        <FileTypeIcon name={activeFile.split('/').pop() ?? activeFile} />
        <span className="min-w-0 truncate">{activeFile}</span>
      </p>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="min-w-0 p-1">
          {isBinary ? (
            <p className="px-1.5 py-1 text-xs text-muted-foreground">
              No text outline for this file type.
            </p>
          ) : file.isPending ? (
            <div className="grid gap-2 p-1">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ) : file.isError ? (
            <PanelError title="Could not read file" error={file.error} />
          ) : symbols.length === 0 ? (
            <p className="px-1.5 py-1 text-xs text-muted-foreground">
              No symbols or headings in this file.
            </p>
          ) : (
            symbols.map((symbol) => (
              <button
                key={`${symbol.line}-${symbol.name}`}
                type="button"
                onClick={() => {
                  openFile(activeFile);
                  requestLineReveal(activeFile, symbol.line);
                }}
                className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-sm hover:bg-accent"
                style={{
                  paddingLeft: `${symbol.depth > 0 ? (symbol.depth - 1) * 12 + 6 : 6}px`,
                }}
              >
                <span className="min-w-0 flex-1 truncate">{symbol.name}</span>
                <span className="shrink-0 text-mini text-muted-foreground">
                  {symbol.kind} · {symbol.line}
                </span>
              </button>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
