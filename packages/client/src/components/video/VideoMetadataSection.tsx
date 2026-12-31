import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clapperboard, Download, Info, LayoutGrid, List, RefreshCw, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { useTRPC } from '@/lib/trpc';

/** Video slice 14 (parity §12 remainder + §13): library views
 * (movies/shows/music-videos/other with season grouping, collections,
 * duplicates), grid/list browse with genre/year/rating/watched/
 * resolution filters, poster + thumbnail preview, media-information
 * readout (container/streams/tags/chapters/attachments), tag
 * write-back, cover/attachment save, checksum verify, library
 * export/import/rebuild. */

type View = 'all' | 'movies' | 'shows' | 'music-videos' | 'other';

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadBase64(name: string, base64: string, mimetype: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: mimetype }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function VideoMetadataSection({
  currentPath,
  onPlay,
}: {
  currentPath: string;
  onPlay: (path: string, resumeSec: number) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>('all');
  const [grid, setGrid] = useState(true);
  const [genre, setGenre] = useState('');
  const [watched, setWatched] = useState<'all' | 'watched' | 'unwatched'>('all');
  const [resolution, setResolution] = useState<'all' | 'sd' | 'hd' | 'full-hd' | 'uhd'>('all');
  const [sort, setSort] = useState<'title' | 'year' | 'rating' | 'duration' | 'size' | 'recent'>(
    'title',
  );
  const [selectedPath, setSelectedPath] = useState('');
  const [expectedHash, setExpectedHash] = useState('');
  const [tagTitle, setTagTitle] = useState('');
  const [tagGenre, setTagGenre] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

  const views = useQuery(trpc.video.libraryViews.queryOptions());
  const browse = useQuery(
    trpc.video.libraryBrowse.queryOptions({
      view,
      genre: genre || undefined,
      watched,
      resolution,
      sort,
      limit: 200,
    }),
  );
  const infoPath = selectedPath || currentPath;
  const mediaInfo = useQuery(
    trpc.video.mediaInfo.queryOptions({ path: infoPath }, { enabled: infoPath.length > 0 }),
  );
  const poster = useQuery(
    trpc.video.posterArt.queryOptions({ path: infoPath }, { enabled: infoPath.length > 0 }),
  );
  const thumbnail = useQuery(
    trpc.video.thumbnail.queryOptions({ path: infoPath }, { enabled: infoPath.length > 0 }),
  );
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: [['video']] });
  const onError = (error: { message: string }) => toast.add({ title: error.message });

  const editTags = useMutation(
    trpc.video.editTags.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Tags written to file' });
        invalidate();
      },
      onError,
    }),
  );
  const extract = useMutation(
    trpc.video.extractAttachment.mutationOptions({
      onSuccess: (result) => downloadBase64(result.fileName, result.base64, result.mimetype),
      onError,
    }),
  );
  const runChecksum = async () => {
    try {
      const result = await queryClient.fetchQuery(
        trpc.video.checksum.queryOptions({
          path: infoPath,
          expectedSha256: expectedHash || undefined,
        }),
      );
      toast.add({
        title:
          result.status === 'match'
            ? 'Checksum matches'
            : result.status === 'mismatch'
              ? 'Checksum MISMATCH'
              : `SHA-256 ${result.actual.slice(0, 16)}…`,
      });
    } catch (error) {
      onError(error as Error);
    }
  };
  const runExport = async () => {
    try {
      const result = await queryClient.fetchQuery(trpc.video.libraryExport.queryOptions());
      downloadText('dockflow-video-library.json', JSON.stringify(result, null, 2));
    } catch (error) {
      onError(error as Error);
    }
  };
  const importLibrary = useMutation(
    trpc.video.libraryImport.mutationOptions({
      onSuccess: (result) => {
        toast.add({
          title: `Library import: ${result.added} added, ${result.updated} updated, ${result.playlistsCreated} playlists, ${result.bookmarksCreated} bookmarks`,
        });
        invalidate();
      },
      onError,
    }),
  );
  const rebuild = useMutation(
    trpc.video.libraryRebuild.mutationOptions({
      onSuccess: (result) => {
        toast.add({
          title: `Library rebuilt: ${result.removed} removed, ${result.scanned} scanned`,
        });
        invalidate();
      },
      onError,
    }),
  );

  const facets = views.data?.facets;
  const artwork = poster.data?.folderArt?.dataUrl ?? thumbnail.data?.dataUrl ?? null;

  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Clapperboard className="size-4" /> Library views &amp; media info
      </h3>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['all', 'All'],
            ['movies', `Movies ${facets?.views.movies ?? ''}`],
            ['shows', `Shows ${facets?.views.shows ?? ''}`],
            ['music-videos', `Music videos ${facets?.views['music-videos'] ?? ''}`],
            ['other', `Other ${facets?.views.other ?? ''}`],
          ] as Array<[View, string]>
        ).map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={view === value ? 'default' : 'outline'}
            onClick={() => setView(value)}
          >
            {label}
          </Button>
        ))}
        <Button
          size="sm"
          variant="outline"
          aria-label={grid ? 'List view' : 'Grid view'}
          onClick={() => setGrid(!grid)}
        >
          {grid ? <List /> : <LayoutGrid />}
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        <ChoiceSelect
          aria-label="Genre filter"
          className="bg-transparent text-xs"
          value={genre}
          onValueChange={(e) => setGenre(e)}
        >
          <option value="">Any genre</option>
          {(facets?.genres ?? []).map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </ChoiceSelect>
        <ChoiceSelect
          aria-label="Watched filter"
          className="bg-transparent text-xs"
          value={watched}
          onValueChange={(e) => setWatched(e as typeof watched)}
        >
          <option value="all">Watched: all</option>
          <option value="watched">Watched</option>
          <option value="unwatched">Unwatched</option>
        </ChoiceSelect>
        <ChoiceSelect
          aria-label="Resolution filter"
          className="bg-transparent text-xs"
          value={resolution}
          onValueChange={(e) => setResolution(e as typeof resolution)}
        >
          <option value="all">Any resolution</option>
          <option value="sd">SD</option>
          <option value="hd">HD</option>
          <option value="full-hd">Full HD</option>
          <option value="uhd">UHD</option>
        </ChoiceSelect>
        <ChoiceSelect
          aria-label="Sort library"
          className="bg-transparent text-xs"
          value={sort}
          onValueChange={(e) => setSort(e as typeof sort)}
        >
          <option value="title">Title</option>
          <option value="year">Year</option>
          <option value="rating">Rating</option>
          <option value="duration">Duration</option>
          <option value="size">Size</option>
          <option value="recent">Recently played</option>
        </ChoiceSelect>
      </div>
      {grid ? (
        <div className="grid grid-cols-3 gap-1">
          {(browse.data?.items ?? []).map((item) => (
            <Button
              variant="ghost"
              size="sm"
              key={item.id}
              type="button"
              className={`rounded px-1 py-2 text-start text-xs hover:bg-accent ${item.missing ? 'opacity-50' : ''}`}
              onClick={() => setSelectedPath(item.path)}
              onDoubleClick={() => onPlay(item.path, 0)}
            >
              <span className="block truncate font-medium">{item.title}</span>
              <span className="text-muted-foreground">
                {item.year ?? ''}
                {item.season !== null ? ` S${item.season}E${item.episode}` : ''}
                {item.rating ? ` · ${item.rating}★` : ''}
                {item.watched ? ' · watched' : ''}
              </span>
            </Button>
          ))}
        </div>
      ) : (
        <div>
          {(browse.data?.items ?? []).map((item) => (
            <Button
              variant="row"
              size="sm"
              key={item.id}
              type="button"
              className={`block w-full truncate rounded px-2 py-1 text-start text-sm hover:bg-accent ${item.missing ? 'opacity-50' : ''}`}
              onClick={() => setSelectedPath(item.path)}
              onDoubleClick={() => onPlay(item.path, 0)}
            >
              {item.title}
              <span className="text-xs text-muted-foreground">
                {item.year ? ` (${item.year})` : ''}
                {item.height ? ` · ${item.height}p` : ''}
              </span>
            </Button>
          ))}
        </div>
      )}
      {browse.data?.total === 0 ? (
        <p className="text-xs text-muted-foreground">Nothing in this view yet.</p>
      ) : null}
      {(views.data?.shows.length ?? 0) > 0 ? (
        <div className="text-xs text-muted-foreground">
          {views.data?.shows.map((show) => (
            <p key={show.title}>
              {show.title}: {show.episodeCount} episodes, {show.watchedCount} watched
              {show.seasons.some((s) => s.missingEpisodes.length > 0)
                ? ` · missing ${show.seasons
                    .flatMap((s) => s.missingEpisodes.map((e) => `S${s.season}E${e}`))
                    .join(', ')}`
                : ''}
            </p>
          ))}
        </div>
      ) : null}
      {(views.data?.collections.length ?? 0) > 0 ? (
        <div className="text-xs text-muted-foreground">
          {views.data?.collections.map((collection) => (
            <p key={collection.name}>
              Collection {collection.name}: {collection.items.length} films
            </p>
          ))}
        </div>
      ) : null}
      {(views.data?.duplicates.length ?? 0) > 0 ? (
        <div className="text-xs text-muted-foreground">
          {views.data?.duplicates.map((group) => (
            <p key={`${group.reason}-${group.items[0]?.id}`}>
              Duplicates ({group.reason}): {group.items.map((i) => i.path).join(' · ')}
            </p>
          ))}
        </div>
      ) : null}
      {infoPath ? (
        <div className="flex flex-col gap-1">
          <h4 className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <Info className="size-4" /> Media information
          </h4>
          {artwork ? (
            <img
              src={artwork}
              alt="Poster or thumbnail"
              className="aspect-video max-h-40 w-full rounded object-cover"
            />
          ) : null}
          {poster.data ? (
            <p className="text-xs text-muted-foreground">
              Poster: {poster.data.source}
              {poster.data.folderArt ? ` (${poster.data.folderArt.fileName})` : ''}
              {poster.data.embedded.length > 0
                ? ` · embedded ${poster.data.embedded[0]?.width}×${poster.data.embedded[0]?.height}`
                : ''}
            </p>
          ) : null}
          {mediaInfo.data ? (
            <div className="text-xs">
              <p>
                {mediaInfo.data.container} · {mediaInfo.data.durationLabel} ·{' '}
                {mediaInfo.data.sizeLabel} · {mediaInfo.data.bitrateLabel}
              </p>
              {mediaInfo.data.streams.map((stream) => (
                <p key={stream.index} className="truncate text-muted-foreground">
                  {stream.detail}
                </p>
              ))}
              {mediaInfo.data.tags.map((tag) => (
                <p key={tag.key} className="truncate text-muted-foreground">
                  {tag.label}: {tag.value}
                </p>
              ))}
              {mediaInfo.data.chapters.length > 0 ? (
                <p className="text-muted-foreground">
                  Chapters: {mediaInfo.data.chapters.map((c) => c.title ?? '—').join(' · ')}
                </p>
              ) : null}
              {mediaInfo.data.attachments.map((attachment) => (
                <div key={attachment.streamIndex} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {attachment.attachedPic ? 'Cover art' : 'Attachment'}:{' '}
                    {attachment.filename ?? attachment.codec}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      extract.mutate({ path: infoPath, streamIndex: attachment.streamIndex })
                    }
                  >
                    <Download /> Save
                  </Button>
                </div>
              ))}
            </div>
          ) : mediaInfo.isError ? (
            <p className="text-xs text-muted-foreground">{mediaInfo.error.message}</p>
          ) : null}
          <div className="flex gap-1">
            <Input
              value={tagTitle}
              onChange={(e) => setTagTitle(e.target.value)}
              aria-label="Tag title"
              placeholder="Title tag"
            />
            <Input
              value={tagGenre}
              onChange={(e) => setTagGenre(e.target.value)}
              aria-label="Tag genre"
              placeholder="Genre tag"
            />
            <Button
              size="sm"
              variant="outline"
              disabled={!tagTitle && !tagGenre}
              onClick={() =>
                editTags.mutate({
                  path: infoPath,
                  tags: {
                    ...(tagTitle ? { title: tagTitle } : {}),
                    ...(tagGenre ? { genre: tagGenre } : {}),
                  },
                })
              }
            >
              Write tags
            </Button>
          </div>
          <div className="flex gap-1">
            <Input
              value={expectedHash}
              onChange={(e) => setExpectedHash(e.target.value)}
              aria-label="Expected SHA-256"
              placeholder="Expected SHA-256 (optional)"
            />
            <Button size="sm" variant="outline" onClick={() => void runChecksum()}>
              Checksum
            </Button>
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => void runExport()}>
          <Download /> Export library
        </Button>
        <Button size="sm" variant="outline" onClick={() => importRef.current?.click()}>
          <Upload /> Import library
        </Button>
        <input
          ref={importRef}
          type="file"
          accept="application/json"
          className="hidden"
          aria-label="Import library JSON"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              importLibrary.mutate({ payload: JSON.parse(await file.text()) });
            } catch {
              toast.add({ title: 'Library import file is not valid JSON' });
            }
            e.target.value = '';
          }}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => rebuild.mutate({ folder: '.' })}
          disabled={rebuild.isPending}
        >
          <RefreshCw /> Rebuild from files
        </Button>
      </div>
    </section>
  );
}
