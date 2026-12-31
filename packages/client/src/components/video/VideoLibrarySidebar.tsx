import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Clapperboard, ListVideo, Plus, ScanSearch, Star } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelSidebar } from '@/components/panel-sidebar';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { VideoAccessSection } from '@/components/video/VideoAccessSection';
import { VideoAndMoreSection } from '@/components/video/VideoAndMoreSection';
import { VideoAudioCodecsSection } from '@/components/video/VideoAudioCodecsSection';
import { VideoChaptersSection } from '@/components/video/VideoChaptersSection';
import { VideoCodecsSection } from '@/components/video/VideoCodecsSection';
import { VideoContainersSection } from '@/components/video/VideoContainersSection';
import { VideoConvertSection } from '@/components/video/VideoConvertSection';
import { VideoDiscCaptureSection } from '@/components/video/VideoDiscCaptureSection';
import { VideoEffectsSection } from '@/components/video/VideoEffectsSection';
import { VideoExtensionsSection } from '@/components/video/VideoExtensionsSection';
import { VideoHardLimitsSection } from '@/components/video/VideoHardLimitsSection';
import { VideoHomeSection } from '@/components/video/VideoHomeSection';
import { VideoHotkeysSection } from '@/components/video/VideoHotkeysSection';
import { VideoInterfaceSection } from '@/components/video/VideoInterfaceSection';
import { VideoMenusSection } from '@/components/video/VideoMenusSection';
import { VideoMetadataSection } from '@/components/video/VideoMetadataSection';
import { VideoMoreSection } from '@/components/video/VideoMoreSection';
import { VideoNetworkSection } from '@/components/video/VideoNetworkSection';
import { VideoPerformanceSection } from '@/components/video/VideoPerformanceSection';
import { VideoPipelineSection } from '@/components/video/VideoPipelineSection';
import { VideoPlaybackDepthSection } from '@/components/video/VideoPlaybackDepthSection';
import { VideoPreferencesSection } from '@/components/video/VideoPreferencesSection';
import { VideoPrivacySection } from '@/components/video/VideoPrivacySection';
import { VideoSessionSection } from '@/components/video/VideoSessionSection';
import { VideoCastSection } from '@/components/video/video-cast-section';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { parseIdList } from '@/lib/parse-id-list';
import { serialiseIdList } from '@/lib/serialise-id-list';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';
import type { RemoteCommand } from '@/lib/video-extensions';
import { VIDEO_DOCKED_SECTIONS, type VideoStatusInput } from '@/lib/video-interface';
import { VIDEO_MENU_REVEAL_EVENT } from '@/lib/video-menus';
import { fetchAllKeysetPages } from '../../lib/fetch-all-keyset-pages';
/** Video library sidebar (slice 3): scan, continue watching, library
 * grid/list, playlists + smart playlists, bookmarks for current file. */

export function VideoLibrarySidebar({
  currentPath,
  positionSec,
  onPlay,
  onSeek,
  onPlayUrl,
  ambient,
  theatre,
  onToggleAmbient,
  onToggleTheatre,
  currentTitle,
  onApplyFilter,
  onRemoteCommand,
  openSection,
  subtitlesSection,
  displaySection,
  audioSection,
  playlistSection,
  snapshotSection,
  statusLine,
}: {
  statusLine: VideoStatusInput;
  currentPath: string;
  currentTitle: string;
  onApplyFilter: (chain: string) => void;
  onRemoteCommand: (command: RemoteCommand) => void;
  positionSec: number;
  onPlay: (path: string, resumeSec: number) => void;
  onSeek: (sec: number) => void;
  onPlayUrl: (url: string) => void;
  ambient: boolean;
  theatre: boolean;
  onToggleAmbient: () => void;
  onToggleTheatre: () => void;
  openSection?: ReactNode;
  subtitlesSection?: ReactNode;
  displaySection?: ReactNode;
  audioSection?: ReactNode;
  playlistSection?: ReactNode;
  snapshotSection?: ReactNode;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const dockedSpec = useSetting<string>('video.dockedSections');
  const docked = parseIdList(dockedSpec ?? '', VIDEO_DOCKED_SECTIONS).visible;
  const show = (id: (typeof VIDEO_DOCKED_SECTIONS)[number]) => docked.includes(id);
  // Menu commands reveal their section (#1819): unhide it first when
  // the docked-sections setting hides it, then scroll + focus it.
  useEffect(() => {
    const onReveal = (event: Event) => {
      const section = (event as CustomEvent<{ section?: string }>).detail?.section;
      if (!section) return;
      const dockedId = VIDEO_DOCKED_SECTIONS.find((id) => id === section);
      if (dockedId && !docked.includes(dockedId)) {
        const parsed = parseIdList(dockedSpec ?? '', VIDEO_DOCKED_SECTIONS);
        updateSettingsValues({
          'video.dockedSections': serialiseIdList(
            [...parsed.visible, dockedId],
            parsed.hidden.filter((id) => id !== dockedId),
          ),
        });
      }
      requestAnimationFrame(() => {
        const target = document.querySelector<HTMLElement>(
          `[data-video-section="${CSS.escape(section)}"]`,
        );
        target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        target?.focus({ preventScroll: true });
      });
    };
    window.addEventListener(VIDEO_MENU_REVEAL_EVENT, onReveal);
    return () => window.removeEventListener(VIDEO_MENU_REVEAL_EVENT, onReveal);
  }, [docked, dockedSpec]);
  const queryClient = useQueryClient();
  const [folder, setFolder] = useState('.');
  const [search, setSearch] = useState('');
  const [playlistName, setPlaylistName] = useState('');
  const [playlistSubmitted, setPlaylistSubmitted] = useState(false);
  const playlistErrors = playlistSubmitted
    ? collectFormErrors([
        {
          fieldId: 'video-playlist-name',
          label: 'Playlist name',
          message: playlistName.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const library = useQuery({
    queryKey: trpc.video.library.queryKey({ search: search || undefined }),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.video.library.query({
          search: search || undefined,
          limit: 200,
          ...(cursor ? { cursor } : {}),
        }),
      ),
  });
  const continueWatching = useQuery({
    queryKey: trpc.video.continueWatching.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.video.continueWatching.query({ limit: 24, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const playlists = useQuery({
    queryKey: trpc.video.playlists.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.video.playlists.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const stats = useQuery(trpc.video.libraryStats.queryOptions());
  const bookmarks = useQuery({
    queryKey: trpc.video.bookmarks.queryKey({ path: currentPath }),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.video.bookmarks.query({
          path: currentPath,
          limit: 50,
          ...(cursor ? { cursor } : {}),
        }),
      ),
    enabled: currentPath.length > 0,
  });
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: [['video']] });
  const scan = useMutation(
    trpc.video.libraryScan.mutationOptions({
      onSuccess: (result) => {
        toast.add({
          title: `Scanned ${result.scanned}: ${result.added} added, ${result.updated} updated, ${result.missing} missing`,
        });
        invalidate();
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const update = useMutation(trpc.video.libraryUpdate.mutationOptions({ onSuccess: invalidate }));
  const createPlaylist = useMutation(
    trpc.video.playlistCreate.mutationOptions({ onSuccess: invalidate }),
  );
  const addBookmark = useMutation(
    trpc.video.bookmarkAdd.mutationOptions({ onSuccess: invalidate }),
  );
  const deleteBookmark = useMutation(
    trpc.video.bookmarkDelete.mutationOptions({ onSuccess: invalidate }),
  );

  return (
    <PanelSidebar
      id="video-library"
      defaultWidth={288}
      className="flex min-w-0 max-w-[45%] flex-col gap-3 overflow-y-auto bg-card p-3 text-card-foreground"
    >
      {openSection ? (
        <div data-video-section="open" tabIndex={-1} className="outline-none">
          {openSection}
        </div>
      ) : null}
      {playlistSection ? (
        <div data-video-section="playlist" tabIndex={-1} className="outline-none">
          {playlistSection}
        </div>
      ) : null}
      <div
        className="flex items-center gap-2 text-sm font-medium outline-none"
        data-video-section="library"
        tabIndex={-1}
      >
        <Clapperboard className="size-4" /> Library
        {stats.data ? (
          <span className="text-xs text-muted-foreground">
            {stats.data.count} items · {stats.data.watched} watched
          </span>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Input
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          aria-label="Library folder"
          placeholder="Folder to scan"
        />
        <Button
          size="sm"
          onClick={() => scan.mutate({ folder, probe: true })}
          disabled={scan.isPending}
        >
          <ScanSearch /> Scan
        </Button>
      </div>
      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-label="Search library"
        placeholder="Search library"
      />
      {(continueWatching.data?.length ?? 0) > 0 ? (
        <section>
          <h3 className="mb-1 text-xs font-medium text-muted-foreground">Continue watching</h3>
          {continueWatching.data?.map((item) => (
            <Button
              variant="row"
              size="sm"
              key={item.id}
              type="button"
              className="block w-full truncate rounded px-2 py-1 text-start text-sm hover:bg-accent"
              onClick={() => onPlay(item.path, item.positionSec)}
            >
              {item.title}
              <span className="text-xs text-muted-foreground">
                {' '}
                · {Math.round(item.positionSec / 60)}m in
              </span>
            </Button>
          ))}
        </section>
      ) : null}
      <section className="min-h-0">
        {(library.data ?? []).map((item) => (
          <div
            key={item.id}
            className={`flex items-center gap-1 rounded px-2 py-1 text-sm hover:bg-accent ${item.missing ? 'opacity-50' : ''}`}
          >
            <Button
              variant="plain"
              size="none"
              type="button"
              className="min-w-0 flex-1 truncate text-start"
              onClick={() => onPlay(item.path, item.watched ? 0 : item.positionSec)}
            >
              {item.title}
              {item.year ? <span className="text-muted-foreground"> ({item.year})</span> : null}
              {item.season !== null ? (
                <span className="text-muted-foreground">
                  {' '}
                  S{item.season}E{item.episode}
                </span>
              ) : null}
              {item.watched ? <span className="text-muted-foreground"> · watched</span> : null}
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={item.favourite ? 'Unfavourite' : 'Favourite'}
              onClick={() => update.mutate({ id: item.id, favourite: !item.favourite })}
            >
              <Star className={`size-4 ${item.favourite ? 'fill-current' : ''}`} />
            </Button>
            <ChoiceSelect
              aria-label="Rating"
              className="bg-transparent text-xs"
              value={item.rating}
              onValueChange={(e) => update.mutate({ id: item.id, rating: Number(e) })}
            >
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}★
                </option>
              ))}
            </ChoiceSelect>
          </div>
        ))}
        {library.data?.length === 0 ? (
          <p className="text-sm text-muted-foreground">No library items yet — scan a folder.</p>
        ) : null}
      </section>
      <section>
        <h3 className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
          <ListVideo className="size-4" /> Playlists
        </h3>
        {(playlists.data ?? []).map((list) => (
          <div key={list.id} className="px-2 py-1 text-sm">
            <span className="font-medium">{list.name}</span>
            <span className="text-xs text-muted-foreground">
              {' '}
              · {list.items.length} items{list.smartRules ? ' · smart' : ''}
            </span>
            {list.items.slice(0, 5).map((item) => (
              <Button
                variant="row"
                size="sm"
                key={item.id}
                type="button"
                className="block w-full truncate ps-3 text-start text-sm hover:bg-accent"
                onClick={() => onPlay(item.path, 0)}
              >
                {item.title}
              </Button>
            ))}
          </div>
        ))}
        <FormErrorSummary errors={playlistErrors} />
        <label htmlFor="video-playlist-name" className="mt-1 block text-xs text-muted-foreground">
          Playlist name
          <RequiredMark />
        </label>
        <div className="mt-1 flex gap-2">
          <Input
            id="video-playlist-name"
            value={playlistName}
            onChange={(e) => setPlaylistName(e.target.value)}
            aria-label="Playlist name"
            aria-required
            aria-invalid={playlistErrors.length > 0 || undefined}
            aria-describedby={playlistErrors.length > 0 ? 'video-playlist-name-error' : undefined}
            placeholder="New playlist"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setPlaylistSubmitted(true);
              if (!playlistName.trim()) {
                focusFormField('video-playlist-name');
                return;
              }
              setPlaylistSubmitted(false);
              createPlaylist.mutate({ name: playlistName.trim(), smartRules: null });
              setPlaylistName('');
              setPlaylistSubmitted(false);
            }}
          >
            <Plus /> Add
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              createPlaylist.mutate({
                name: 'Unwatched favourites',
                smartRules: { unwatched: true, favourite: true },
              })
            }
          >
            Smart
          </Button>
        </div>
        {playlistErrors[0] ? (
          <p id="video-playlist-name-error" className="mt-1 text-xs text-destructive">
            {playlistErrors[0].message}
          </p>
        ) : null}
      </section>
      {currentPath ? (
        <section>
          <h3 className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <Bookmark className="size-4" /> Bookmarks
          </h3>
          {(bookmarks.data ?? []).map((bookmark) => (
            <div key={bookmark.id} className="flex items-center gap-2 px-2 py-1 text-sm">
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="flex-1 text-start hover:bg-accent"
                onClick={() => onSeek(bookmark.positionSec)}
              >
                {bookmark.name ||
                  `${Math.floor(bookmark.positionSec / 60)}:${String(bookmark.positionSec % 60).padStart(2, '0')}`}
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label="Delete bookmark"
                onClick={() => deleteBookmark.mutate({ id: bookmark.id })}
              >
                ×
              </Button>
            </div>
          ))}
          <Button
            size="sm"
            variant="outline"
            onClick={() => addBookmark.mutate({ path: currentPath, positionSec, name: '' })}
          >
            <Plus /> Bookmark here
          </Button>
        </section>
      ) : null}
      {show('metadata') ? (
        <div data-video-section="metadata" tabIndex={-1} className="outline-none">
          <VideoMetadataSection currentPath={currentPath} onPlay={onPlay} />
        </div>
      ) : null}
      {displaySection ? (
        <div data-video-section="display" tabIndex={-1} className="outline-none">
          {displaySection}
        </div>
      ) : null}
      {audioSection ? (
        <div data-video-section="audio" tabIndex={-1} className="outline-none">
          {audioSection}
        </div>
      ) : null}
      {subtitlesSection ? (
        <div data-video-section="subtitles" tabIndex={-1} className="outline-none">
          {subtitlesSection}
        </div>
      ) : null}
      {show('network') ? (
        <div data-video-section="network" tabIndex={-1} className="outline-none">
          <VideoNetworkSection
            currentPath={currentPath}
            onPlayUrl={onPlayUrl}
            onPlayPath={(itemPath) => onPlay(itemPath, 0)}
          />
        </div>
      ) : null}
      {show('cast') ? (
        <div data-video-section="cast" tabIndex={-1} className="outline-none">
          <VideoCastSection currentPath={currentPath} onPlayUrl={onPlayUrl} />
        </div>
      ) : null}
      {show('extensions') ? (
        <div data-video-section="extensions" tabIndex={-1} className="outline-none">
          <VideoExtensionsSection
            currentTitle={currentTitle}
            onPlayUrl={onPlayUrl}
            onApplyFilter={onApplyFilter}
            onRemoteCommand={onRemoteCommand}
          />
        </div>
      ) : null}
      {show('disc') ? (
        <div data-video-section="disc" tabIndex={-1} className="outline-none">
          <VideoDiscCaptureSection onPlayPath={(itemPath) => onPlay(itemPath, 0)} />
        </div>
      ) : null}
      {snapshotSection ? (
        <div data-video-section="snapshot" tabIndex={-1} className="outline-none">
          {snapshotSection}
        </div>
      ) : null}
      {show('convert') ? (
        <div data-video-section="convert" tabIndex={-1} className="outline-none">
          <VideoConvertSection currentPath={currentPath} />
        </div>
      ) : null}
      {show('preferences') ? (
        <div data-video-section="preferences" tabIndex={-1} className="outline-none">
          <VideoPreferencesSection />
        </div>
      ) : null}
      <div data-video-section="interface" tabIndex={-1} className="outline-none">
        <VideoInterfaceSection statusLine={statusLine} />
      </div>
      <div data-video-section="hotkeys" tabIndex={-1} className="outline-none">
        <VideoHotkeysSection />
      </div>
      <VideoPrivacySection />
      <div data-video-section="performance" tabIndex={-1} className="outline-none">
        <VideoPerformanceSection durationSec={positionSec} />
      </div>
      <div data-video-section="hardLimits" tabIndex={-1} className="outline-none">
        <VideoHardLimitsSection />
      </div>
      <div data-video-section="pipeline" tabIndex={-1} className="outline-none">
        <VideoPipelineSection />
      </div>
      <div data-video-section="home" tabIndex={-1} className="outline-none">
        <VideoHomeSection onPlay={onPlay} />
      </div>
      <VideoMenusSection currentPath={currentPath} />
      <div data-video-section="effects" tabIndex={-1} className="outline-none">
        <VideoEffectsSection />
      </div>
      <VideoAccessSection onPlayUrl={onPlayUrl} />
      <VideoSessionSection positionSec={positionSec} />
      <VideoAndMoreSection queueLength={0} />
      <VideoPlaybackDepthSection positionSec={positionSec} />
      <VideoContainersSection currentPath={currentPath} />
      <VideoCodecsSection />
      <VideoAudioCodecsSection />
      <div data-video-section="watch" tabIndex={-1} className="outline-none">
        <VideoChaptersSection />
      </div>
      <VideoMoreSection
        currentPath={currentPath}
        positionSec={positionSec}
        onSeek={onSeek}
        ambient={ambient}
        theatre={theatre}
        onToggleAmbient={onToggleAmbient}
        onToggleTheatre={onToggleTheatre}
      />
    </PanelSidebar>
  );
}
