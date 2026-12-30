/** Music panel sidebar (split from ../MusicPanel.tsx). */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { PanelSidebar } from '@dockflow/lib/components/PanelSidebar';
import { Button } from '@dockflow/lib/components/ui/button';
import { HonestProgress } from '@dockflow/lib/components/ui/progress';
import { toast } from '@dockflow/lib/components/ui/toast';
import { ctxAttrs } from '@dockflow/lib/context-target';
import { Download, Link2, ListMusic, Plus, Search, Sparkles, Upload } from 'lucide-react';
import { MusicSmartPlaylistTemplates } from '@/components/music/music-smart-playlist-templates';
import { PanelSidebar } from '@/components/panel-sidebar';
import { Button } from '@/components/ui/button';
import { HonestProgress } from '@/components/ui/progress';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ctxAttrs } from '@/lib/ctx-attrs';
import { musicContextType } from '@/lib/music-context-type';
import type { MusicSidebarSection } from '@/lib/music-settings';
import { musicTargetPayload } from '@/lib/music-target-payload';
import type { MusicPanelContext } from './use-music-panel';

export function MusicPanelSidebar({ ctx }: { ctx: MusicPanelContext }) {
  const {
    t,
    query,
    setQuery,
    setSubmitted,
    link,
    setLink,
    attested,
    setAttested,
    fileRef,
    residency,
    setResidency,
    queue,
    view,
    setView,
    newPlaylist,
    setNewPlaylist,
    setSmartBuilder,
    setFocusedTarget,
    musicSettings,
    acquire,
    playlists,
    createPlaylist,
    createSmartPlaylist,
    invalidatePlaylists,
    invalidateLibrary,
    importFiles,
  } = ctx;

  return (
    <PanelSidebar
      id="music"
      side="left"
      defaultWidth={288}
      className="flex flex-col gap-3 overflow-y-auto border-e p-3"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(query.trim());
        }}
        className="flex gap-2"
      >
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search any song or artist…"
          aria-label="Search any song or artist"
          className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
        />
        <Button
          variant="plain"
          size="none"
          type="submit"
          className="rounded-md border px-2"
          aria-label="Search"
        >
          <Search className="size-4" />
        </Button>
      </form>

      <div className="rounded-md border p-2">
        <p className="mb-2 flex items-center gap-1 text-sm font-medium">
          <Link2 className="size-4" /> Import from link
        </p>
        <input
          value={link}
          onChange={(event) => setLink(event.target.value)}
          placeholder="Magnet, YouTube, or free-provider link…"
          aria-label="Magnet, YouTube, or free-provider link"
          className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
        />
        <label className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={attested}
            onChange={(event) => setAttested(event.target.checked)}
          />
          I have the right to download and import this content.
        </label>
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={!link || !attested || acquire.isPending}
          className="mt-2 flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
          onClick={() =>
            acquire.mutate(
              { input: link, attested: true },
              {
                onSuccess: () => {
                  toast.successCopy({ done: t('music.importedToLibrary') });
                  fireAndForget('invalidate music library queries', invalidateLibrary());
                },
                onError: (error) => toast.add({ type: 'error', title: error.message }),
              },
            )
          }
        >
          <Download className="size-4" /> {acquire.isPending ? 'Downloading…' : 'Download + import'}
        </Button>
        {acquire.isPending ? (
          <HonestProgress className="mt-2" stage="Downloading and importing…" />
        ) : null}
      </div>

      <div className="rounded-md border p-2">
        <p className="mb-2 flex items-center gap-1 text-sm font-medium">
          <Upload className="size-4" /> Local files
        </p>
        <div className="flex gap-2 text-sm">
          {(['server', 'client'] as const).map((value) => (
            <Button
              variant="outline"
              size="sm"
              key={value}
              type="button"
              aria-pressed={residency === value}
              data-highlight-active={residency === value || undefined}
              onClick={() => setResidency(value)}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {value === 'server' ? 'Keep in DB' : 'Keep on this device'}
            </Button>
          ))}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          multiple
          hidden
          onChange={(event) => void importFiles(event.target.files)}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="mt-2 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
          onClick={() => fileRef.current?.click()}
        >
          Choose audio files…
        </Button>
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">{t('music.library')}</p>
        {musicSettings.sidebarSections
          .filter((section) => section.visible)
          .map((section) => section.id as MusicSidebarSection)
          .map((section) => (
            <Button
              variant="secondary"
              size="default"
              key={section}
              type="button"
              aria-current={view === section || undefined}
              data-highlight-active={view === section || undefined}
              onClick={() => setView(section)}
              className={`rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted ${view === section ? 'font-medium' : ''}`}
            >
              {section === 'browse' ? t('music.browse') : t(`music.${section}`)}
            </Button>
          ))}
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">{t('music.playlists')}</p>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="flex items-center gap-1 text-xs underline"
          onClick={() => setView('queue')}
        >
          <ListMusic className="size-4" /> {t('music.queue')} ({queue.items.length})
        </Button>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!newPlaylist.trim()) return;
          createPlaylist.mutate(
            { name: newPlaylist.trim(), trackIds: [] },
            {
              onSuccess: () => {
                setNewPlaylist('');
                fireAndForget('invalidate music playlists queries', invalidatePlaylists());
              },
            },
          );
        }}
      >
        <input
          value={newPlaylist}
          onChange={(event) => setNewPlaylist(event.target.value)}
          placeholder={t('music.newPlaylist')}
          aria-label={t('music.newPlaylist')}
          className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
        />
        <Button
          variant="plain"
          size="none"
          type="submit"
          className="rounded-md border px-2"
          aria-label={t('music.create')}
        >
          <Plus className="size-4" />
        </Button>
      </form>
      <div className="flex flex-col gap-1">
        {(playlists.data ?? []).map((playlist) => {
          const ids = Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
          return (
            <Button
              variant="secondary"
              size="default"
              key={playlist.id}
              type="button"
              {...ctxAttrs(
                musicContextType('playlist'),
                musicTargetPayload({
                  kind: 'playlist',
                  id: String(playlist.id),
                  label: playlist.name,
                  trackIds: ids,
                }),
              )}
              onClick={() => {
                setView(playlist.id);
                setFocusedTarget({
                  kind: 'playlist',
                  id: String(playlist.id),
                  label: playlist.name,
                  trackIds: ids,
                });
              }}
              aria-current={view === playlist.id || undefined}
              data-highlight-active={view === playlist.id || undefined}
              className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted ${view === playlist.id ? 'font-medium' : ''}`}
            >
              {playlist.kind === 'smart' ? (
                <Sparkles className="size-4 shrink-0" />
              ) : (
                <ListMusic className="size-4 shrink-0" />
              )}
              <span className="min-w-0 flex-1 truncate">{playlist.name}</span>
              <span className="text-xs text-muted-foreground">{ids.length}</span>
            </Button>
          );
        })}
        {playlists.data?.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('music.noPlaylists')}</p>
        )}
        <Button
          variant="ghost"
          size="default"
          type="button"
          onClick={() => setSmartBuilder('new')}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted"
        >
          <Sparkles className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{t('music.smartPlaylist')}</span>
          <Plus className="size-4" />
        </Button>
        <MusicSmartPlaylistTemplates
          onCreate={(templateId, name) =>
            createSmartPlaylist.mutate(
              { name, templateId },
              { onSuccess: () => void invalidatePlaylists() },
            )
          }
        />
      </div>
    </PanelSidebar>
  );
}
