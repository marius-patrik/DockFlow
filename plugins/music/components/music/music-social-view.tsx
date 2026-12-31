import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { fetchAllKeysetPages } from '@dockflow/lib/fetch-all-keyset-pages';
import { parseShareLink } from '@dockflow/lib/parse-share-link';
import { parseTimestamp } from '@dockflow/lib/parse-timestamp';
import type { ShareKind, ShareVisibility } from '@dockflow/plugin-music/functions/music-social';
import { formatTimestamp } from '@dockflow/plugin-music/functions/music-social-format-timestamp';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Copy, Heart, ImageDown, Link2, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchAllMusicPlaylistPages } from '../../functions/fetch-all-music-playlist-pages';
import { getMusicHost } from '../music-host/get-music-host';

/**
 * Music slice 17: Share & social view — per-surface privacy profile,
 * share-link creation (track/album/playlist, start-at timestamp,
 * visibility, expiry), my shares with revoke + share-card download,
 * open-a-share (like/comment/report/save-to-library), account
 * directory with follow/block + profile pages, and the followed
 * activity feed.
 */

function downloadPng(filename: string, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function MusicSocialView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const client = { music: getMusicHost().useMusicClient() };
  const queryClient = useQueryClient();
  const profile = useQuery({ ...trpc.music.socialProfile.queryOptions() });
  const directory = useQuery({
    queryKey: trpc.music.socialDirectory.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.socialDirectory.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const myShares = useQuery({
    queryKey: trpc.music.myShares.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.myShares.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const feed = useQuery({
    queryKey: trpc.music.activityFeed.queryKey(),
    queryFn: async () => {
      let followingCount = 0;
      const entries = await fetchAllKeysetPages(async (cursor) => {
        const page = await client.music.activityFeed.query({
          limit: 50,
          ...(cursor ? { cursor } : {}),
        });
        followingCount = page.followingCount;
        return { items: page.entries, nextCursor: page.nextCursor };
      });
      return { entries, followingCount };
    },
  });
  const library = useQuery({
    queryKey: trpc.music.library.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.library.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const playlists = useQuery({
    queryKey: trpc.music.playlists.queryKey(),
    queryFn: () =>
      fetchAllMusicPlaylistPages((cursor) =>
        client.music.playlists.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
  });

  const [privacy, setPrivacy] = useState({
    profilePublic: false,
    showTopArtists: false,
    showRecentPlays: false,
    showPublicPlaylists: false,
    bio: '',
  });
  useEffect(() => {
    if (profile.data) {
      setPrivacy({
        profilePublic: profile.data.profilePublic,
        showTopArtists: profile.data.showTopArtists,
        showRecentPlays: profile.data.showRecentPlays,
        showPublicPlaylists: profile.data.showPublicPlaylists,
        bio: profile.data.bio,
      });
    }
  }, [profile.data]);

  const [kind, setKind] = useState<ShareKind>('track');
  const [trackId, setTrackId] = useState(0);
  const [albumKey, setAlbumKey] = useState('');
  const [playlistId, setPlaylistId] = useState(0);
  const [startAt, setStartAt] = useState('');
  const [visibility, setVisibility] = useState<ShareVisibility>('link');
  const [expiryDays, setExpiryDays] = useState('');
  const [openInput, setOpenInput] = useState('');
  const [openToken, setOpenToken] = useState('');
  const [comment, setComment] = useState('');
  const [profileUserId, setProfileUserId] = useState('');

  const opened = useQuery({
    ...trpc.music.resolveShare.queryOptions({ token: openToken }),
    enabled: openToken.length > 0,
  });
  const profilePage = useQuery({
    ...trpc.music.socialProfilePage.queryOptions({ userId: profileUserId }),
    enabled: profileUserId.length > 0,
  });

  const invalidate = () => {
    fireAndForget(
      'invalidate music social profile queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.socialProfile.queryKey() }),
    );
    fireAndForget(
      'invalidate music social directory queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.socialDirectory.queryKey() }),
    );
    fireAndForget(
      'invalidate music my shares queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.myShares.queryKey() }),
    );
    fireAndForget(
      'invalidate music activity feed queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.activityFeed.queryKey() }),
    );
    if (openToken) {
      fireAndForget(
        'invalidate music resolve share queries',
        queryClient.invalidateQueries({
          queryKey: trpc.music.resolveShare.queryKey({ token: openToken }),
        }),
      );
    }
    if (profileUserId) {
      fireAndForget(
        'invalidate music social profile page queries',
        queryClient.invalidateQueries({
          queryKey: trpc.music.socialProfilePage.queryKey({ userId: profileUserId }),
        }),
      );
    }
  };
  const onError = (error: { message: string }) =>
    toast.add({ type: 'error', title: error.message });

  const updateProfile = useMutation(
    trpc.music.updateSocialProfile.mutationOptions({
      onSuccess: () => {
        toast.add({ type: 'success', title: t('music.socialSaved') });
        invalidate();
      },
      onError,
    }),
  );
  const createShare = useMutation(
    trpc.music.createShare.mutationOptions({
      onSuccess: async (data) => {
        await navigator.clipboard.writeText(`${window.location.origin}${data.link}`);
        toast.add({ type: 'success', title: t('music.socialLinkCopied') });
        setOpenToken(data.token);
        invalidate();
      },
      onError,
    }),
  );
  const revokeShare = useMutation(
    trpc.music.revokeShare.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const shareCard = useMutation(
    trpc.music.shareCard.mutationOptions({
      onSuccess: (data) => downloadPng(data.filename, data.pngBase64),
      onError,
    }),
  );
  const likeShare = useMutation(
    trpc.music.likeShare.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const commentShare = useMutation(
    trpc.music.commentShare.mutationOptions({
      onSuccess: () => {
        setComment('');
        invalidate();
      },
      onError,
    }),
  );
  const deleteComment = useMutation(
    trpc.music.deleteShareComment.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const reportShare = useMutation(
    trpc.music.reportShare.mutationOptions({
      onSuccess: () => toast.add({ type: 'success', title: t('music.socialReported') }),
      onError,
    }),
  );
  const saveShared = useMutation(
    trpc.music.saveSharedToLibrary.mutationOptions({
      onSuccess: (data) => {
        toast.add({
          type: 'success',
          title: t('music.socialSavedToLibrary', {
            added: data.added,
            reused: data.reused,
          }),
        });
        fireAndForget(
          'invalidate music library queries',
          queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
        );
        fireAndForget(
          'invalidate music playlists queries',
          queryClient.invalidateQueries({ queryKey: trpc.music.playlists.queryKey() }),
        );
      },
      onError,
    }),
  );
  const followAccount = useMutation(
    trpc.music.followAccount.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const blockAccount = useMutation(
    trpc.music.blockAccount.mutationOptions({ onSuccess: invalidate, onError }),
  );

  const albums = [
    ...new Map(
      (library.data ?? [])
        .filter((track) => track.album)
        .map((track) => [
          `${track.albumArtist || track.artist}|${track.album}`,
          { artist: track.albumArtist || track.artist, album: track.album },
        ]),
    ).values(),
  ].sort((a, b) => a.album.localeCompare(b.album));

  const submitShare = () => {
    const album = albums.find((entry) => `${entry.artist}|${entry.album}` === albumKey);
    createShare.mutate({
      kind,
      trackId: kind === 'track' && trackId > 0 ? trackId : undefined,
      playlistId: kind === 'playlist' && playlistId > 0 ? playlistId : undefined,
      albumArtist: kind === 'album' ? album?.artist : undefined,
      album: kind === 'album' ? album?.album : undefined,
      startSec: parseTimestamp(startAt) ?? 0,
      visibility,
      expiresInDays: expiryDays.trim() ? Number(expiryDays) : null,
    });
  };

  const share = opened.data;
  const page = profilePage.data;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t('music.socialHint')}</p>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t('music.socialPrivacy')}</h3>
        {profile.data && (
          <p className="text-xs text-muted-foreground">
            {t('music.socialFollowers', {
              followers: profile.data.followerCount,
              following: profile.data.followingCount,
              shares: profile.data.shareCount,
            })}
          </p>
        )}
        {(
          [
            ['profilePublic', 'music.socialProfilePublic'],
            ['showTopArtists', 'music.socialShowTopArtists'],
            ['showRecentPlays', 'music.socialShowRecentPlays'],
            ['showPublicPlaylists', 'music.socialShowPublicPlaylists'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={privacy[key]}
              onCheckedChange={(event) => setPrivacy({ ...privacy, [key]: event })}
            />
            {t(label)}
          </label>
        ))}
        <Input
          value={privacy.bio}
          maxLength={280}
          placeholder={t('music.socialBio')}
          aria-label={t('music.socialBio')}
          onChange={(event) => setPrivacy({ ...privacy, bio: event.target.value })}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
        />
        <Button
          variant="plain"
          size="none"
          type="button"
          className="w-fit rounded-md border px-3 py-1.5 text-sm"
          onClick={() => updateProfile.mutate(privacy)}
        >
          {t('music.socialSaveProfile')}
        </Button>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t('music.socialCreateShare')}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <ChoiceSelect
            aria-label={t('a11y.shareKind')}
            value={kind}
            onValueChange={(event) => setKind(event as ShareKind)}
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
          >
            <option value="track">{t('music.socialKindTrack')}</option>
            <option value="album">{t('music.socialKindAlbum')}</option>
            <option value="playlist">{t('music.socialKindPlaylist')}</option>
          </ChoiceSelect>
          {kind === 'track' && (
            <ChoiceSelect
              aria-label={t('a11y.shareTrack')}
              value={trackId}
              onValueChange={(event) => setTrackId(Number(event))}
              className="min-w-56 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
            >
              <option value={0}>—</option>
              {(library.data ?? []).map((track) => (
                <option key={track.id} value={track.id}>
                  {track.artist} — {track.title}
                </option>
              ))}
            </ChoiceSelect>
          )}
          {kind === 'album' && (
            <ChoiceSelect
              aria-label={t('a11y.shareTrack')}
              value={albumKey}
              onValueChange={(event) => setAlbumKey(event)}
              className="min-w-56 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
            >
              <option value="">—</option>
              {albums.map((entry) => (
                <option
                  key={`${entry.artist}|${entry.album}`}
                  value={`${entry.artist}|${entry.album}`}
                >
                  {entry.artist} — {entry.album}
                </option>
              ))}
            </ChoiceSelect>
          )}
          {kind === 'playlist' && (
            <ChoiceSelect
              aria-label={t('a11y.playlist')}
              value={playlistId}
              onValueChange={(event) => setPlaylistId(Number(event))}
              className="min-w-56 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
            >
              <option value={0}>—</option>
              {(playlists.data ?? []).map((playlist) => (
                <option key={playlist.id} value={playlist.id}>
                  {playlist.name}
                </option>
              ))}
            </ChoiceSelect>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={startAt}
            placeholder={t('music.socialStartAt')}
            aria-label={t('music.socialStartAt')}
            onChange={(event) => setStartAt(event.target.value)}
            className="w-36 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <ChoiceSelect
            aria-label={t('a11y.visibility')}
            value={visibility}
            onValueChange={(event) => setVisibility(event as ShareVisibility)}
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
          >
            <option value="link">{t('music.socialVisibilityLink')}</option>
            <option value="public">{t('music.socialVisibilityPublic')}</option>
          </ChoiceSelect>
          <Input
            value={expiryDays}
            inputMode="numeric"
            placeholder={t('music.socialExpiry')}
            aria-label={t('music.socialExpiry')}
            onChange={(event) => setExpiryDays(event.target.value)}
            className="w-52 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Button
            variant="plain"
            size="none"
            type="button"
            className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm"
            onClick={submitShare}
          >
            <Link2 className="size-4" /> {t('music.socialCreate')}
          </Button>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t('music.socialMyShares')}</h3>
        {(myShares.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">{t('music.socialNoShares')}</p>
        )}
        {(myShares.data ?? []).map((entry) => (
          <div
            key={entry.token}
            className="flex flex-wrap items-center gap-2 rounded-md border p-2"
          >
            <span className="min-w-0 flex-1 truncate text-sm">
              {entry.title}
              {entry.artist ? ` — ${entry.artist}` : ''}{' '}
              <span className="text-xs text-muted-foreground">
                {t('music.socialTracksCount', { count: entry.trackCount })} ·{' '}
                {t('music.socialLikes', { count: entry.likes })}
                {entry.revoked ? ` · ${t('music.socialRevoked')}` : ''}
              </span>
            </span>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
              onClick={async () => {
                await navigator.clipboard.writeText(`${window.location.origin}${entry.link}`);
                toast.add({ type: 'success', title: t('music.socialLinkCopied') });
              }}
            >
              <Copy className="size-3.5" /> {t('music.socialCopyLink')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
              onClick={() => shareCard.mutate({ token: entry.token })}
            >
              <ImageDown className="size-3.5" /> {t('music.socialCard')}
            </Button>
            {!entry.revoked && (
              <Button
                variant="outline"
                size="sm"
                type="button"
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
                onClick={() => revokeShare.mutate({ token: entry.token })}
              >
                {t('music.socialRevoke')}
              </Button>
            )}
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t('music.socialOpenShare')}</h3>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = parseShareLink(openInput);
            if (parsed) setOpenToken(parsed.token);
          }}
        >
          <Input
            value={openInput}
            placeholder={t('music.socialOpenPlaceholder')}
            aria-label={t('music.socialOpenPlaceholder')}
            onChange={(event) => setOpenInput(event.target.value)}
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Button
            variant="plain"
            size="none"
            type="submit"
            className="rounded-md border px-3 py-1.5 text-sm"
          >
            {t('music.socialOpen')}
          </Button>
        </form>
        {opened.isError && <p className="text-sm text-destructive">{opened.error.message}</p>}
        {share && (
          <div className="flex flex-col gap-2 rounded-md border p-3">
            <p className="text-sm font-medium">
              {share.title}
              {share.artist ? ` — ${share.artist}` : ''}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('music.socialSharedBy', { name: share.ownerName })} ·{' '}
              {t('music.socialTracksCount', { count: share.trackCount })}
              {share.startSec > 0
                ? ` · ${t('music.socialStartsAt', { time: formatTimestamp(share.startSec) })}`
                : ''}
            </p>
            <ol className="flex flex-col gap-0.5 text-sm">
              {share.tracks.slice(0, 50).map((track, index) => (
                <li
                  key={`${track.artist}|${track.album}|${track.title}|${track.durationMs ?? ''}`}
                  className="truncate"
                >
                  {index + 1}. {track.artist} — {track.title}
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
                onClick={() => likeShare.mutate({ token: share.token, like: !share.likedByMe })}
              >
                <Heart className={`size-3.5 ${share.likedByMe ? 'fill-current' : ''}`} />
                {share.likedByMe ? t('music.socialLiked') : t('music.socialLike')} ({share.likes})
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
                onClick={() => saveShared.mutate({ token: share.token })}
              >
                {t('music.socialSaveToLibrary')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
                onClick={() => shareCard.mutate({ token: share.token })}
              >
                {t('music.socialCard')}
              </Button>
              {!share.isOwner && (
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
                  onClick={() =>
                    reportShare.mutate({ token: share.token, commentId: null, reason: '' })
                  }
                >
                  {t('music.socialReport')}
                </Button>
              )}
            </div>
            <h4 className="text-sm font-medium">{t('music.socialComments')}</h4>
            {share.comments.map((entry) => (
              <div key={entry.id} className="flex items-start gap-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{entry.authorName}</span> {entry.body}
                </span>
                {(entry.mine || share.isOwner) && (
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    aria-label={t('music.socialDeleteComment')}
                    onClick={() => deleteComment.mutate({ commentId: entry.id })}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            ))}
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (comment.trim()) {
                  commentShare.mutate({ token: share.token, body: comment.trim() });
                }
              }}
            >
              <Input
                value={comment}
                maxLength={500}
                placeholder={t('music.socialCommentPlaceholder')}
                aria-label={t('music.socialCommentPlaceholder')}
                onChange={(event) => setComment(event.target.value)}
                className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
              />
              <Button
                variant="plain"
                size="none"
                type="submit"
                className="rounded-md border px-3 py-1.5 text-sm"
              >
                {t('music.socialComment')}
              </Button>
            </form>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t('music.socialFeed')}</h3>
        {(feed.data?.entries ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">{t('music.socialFeedEmpty')}</p>
        )}
        {(feed.data?.entries ?? []).map((entry) => (
          <Button
            variant="plain"
            size="none"
            key={`${entry.userId}|${entry.atMs}|${entry.kind}|${entry.title}`}
            type="button"
            disabled={!entry.token}
            className="truncate rounded-md border p-2 text-start text-sm disabled:opacity-70"
            onClick={() => entry.token && setOpenToken(entry.token)}
          >
            <span className="font-medium">{entry.userName}</span>{' '}
            {entry.kind === 'share' ? t('music.socialShared') : t('music.socialPlayed')}{' '}
            {entry.artist ? `${entry.artist} — ` : ''}
            {entry.title}
          </Button>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t('music.socialDirectory')}</h3>
        {(directory.data ?? []).map((account) => (
          <div key={account.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
            <span className="min-w-0 flex-1 truncate text-sm">{account.name}</span>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
              onClick={() => setProfileUserId(account.id)}
            >
              {t('music.socialViewProfile')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
              disabled={account.blocked}
              onClick={() =>
                followAccount.mutate({ userId: account.id, follow: !account.following })
              }
            >
              <UserPlus className="size-3.5" />
              {account.following ? t('music.socialFollowingAccount') : t('music.socialFollow')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
              onClick={() => blockAccount.mutate({ userId: account.id, block: !account.blocked })}
            >
              <Ban className="size-3.5" />
              {account.blocked ? t('music.socialUnblock') : t('music.socialBlock')}
            </Button>
          </div>
        ))}
        {page && (
          <div className="flex flex-col gap-2 rounded-md border p-3">
            <p className="text-sm font-medium">{page.name}</p>
            {page.bio && <p className="text-sm text-muted-foreground">{page.bio}</p>}
            <p className="text-xs text-muted-foreground">
              {t('music.socialFollowers', {
                followers: page.followerCount,
                following: page.followingCount,
                shares: page.publicPlaylists.length,
              })}
            </p>
            {!page.profilePublic && !page.isSelf && (
              <p className="text-sm text-muted-foreground">{t('music.socialPrivateProfile')}</p>
            )}
            {page.topArtists.length > 0 && (
              <>
                <h4 className="text-sm font-medium">{t('music.socialTopArtists')}</h4>
                <p className="text-sm">
                  {page.topArtists.map((entry) => `${entry.artist} (${entry.plays})`).join(' · ')}
                </p>
              </>
            )}
            {page.recentPlays.length > 0 && (
              <>
                <h4 className="text-sm font-medium">{t('music.socialRecentPlays')}</h4>
                {page.recentPlays.slice(0, 10).map((play) => (
                  <p
                    key={`${play.playedAt}|${play.artist}|${play.title}`}
                    className="truncate text-sm"
                  >
                    {play.artist} — {play.title}
                  </p>
                ))}
              </>
            )}
            {page.publicPlaylists.length > 0 && (
              <>
                <h4 className="text-sm font-medium">{t('music.socialPublicPlaylists')}</h4>
                {page.publicPlaylists.map((entry) => (
                  <Button
                    variant="plain"
                    size="none"
                    key={entry.token}
                    type="button"
                    className="truncate rounded-md border p-2 text-start text-sm"
                    onClick={() => setOpenToken(entry.token)}
                  >
                    {entry.title} · {t('music.socialTracksCount', { count: entry.trackCount })}
                  </Button>
                ))}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
