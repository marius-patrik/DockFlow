import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Globe, Play, Radio, Square } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { useTRPC } from '@/lib/trpc';

/**
 * Video slice 5 network section: probe any stream/feed URL (HLS/DASH
 * ladder, podcast episodes), browse the Icecast radio directory, and
 * manage live server relays (RTSP/RTMP/SRT/UDP/FTP → HLS). Playback
 * routing itself lives in the panel's openNetworkUrl.
 */
export function VideoNetworkSection({
  onPlayUrl,
  onPlayPath,
}: {
  onPlayUrl: (url: string) => void;
  onPlayPath: (path: string) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState('');
  const [radioSearch, setRadioSearch] = useState('');
  const [radioEnabled, setRadioEnabled] = useState(false);
  const probe = useMutation(trpc.video.networkProbe.mutationOptions());
  const relays = useQuery(trpc.video.networkSessions.queryOptions());
  const radio = useQuery(
    trpc.video.radioDirectory.queryOptions({ search: radioSearch }, { enabled: radioEnabled }),
  );
  const stopRelay = useMutation(
    trpc.video.networkStop.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries({ queryKey: [['video']] }),
    }),
  );
  const download = useMutation(
    trpc.video.podcastDownload.mutationOptions({
      onSuccess: (result) => {
        toast.add({ title: `Downloaded to ${result.path}` });
        onPlayPath(result.path);
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const result = probe.data;

  return (
    <section>
      <h3 className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Globe className="size-4" /> Network
      </h3>
      <div className="flex gap-1">
        <Input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && url.trim() && onPlayUrl(url.trim())}
          placeholder="rtsp://, https://…m3u8, podcast feed"
          aria-label="Stream or feed URL"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={!url.trim() || probe.isPending}
          onClick={() => probe.mutate({ url: url.trim(), headers: {} })}
        >
          Probe
        </Button>
        <Button size="sm" disabled={!url.trim()} onClick={() => onPlayUrl(url.trim())}>
          <Play /> Play
        </Button>
      </div>
      {probe.error ? <p className="mt-1 text-xs text-destructive">{probe.error.message}</p> : null}
      {result ? (
        <div className="mt-1 text-xs text-muted-foreground">
          <p>
            {result.classification.label}
            {result.classification.needsRelay ? ' — plays via server relay' : ''}
            {result.hls
              ? ` · ${result.hls.variants.length} variants${result.hls.isLive ? ' · live' : ''}`
              : ''}
            {result.dash
              ? ` · ${result.dash.representations.length} representations${result.dash.isLive ? ' · live' : ''}`
              : ''}
          </p>
          {result.hls?.variants.map((variant) => (
            <p key={variant.uri} className="tabular-nums">
              {variant.height ? `${variant.height}p` : 'variant'}
              {variant.bandwidth ? ` · ${Math.round(variant.bandwidth / 1000)} kbps` : ''}
              {variant.codecs ? ` · ${variant.codecs}` : ''}
            </p>
          ))}
          {result.podcast ? (
            <div className="mt-1">
              <p className="font-medium text-foreground">{result.podcast.title}</p>
              {result.podcast.episodes.slice(0, 20).map((episode) => (
                <div key={episode.guid ?? episode.url} className="flex items-center gap-1 py-0.5">
                  <button
                    type="button"
                    className="flex-1 truncate text-left hover:bg-accent"
                    onClick={() => onPlayUrl(episode.url)}
                  >
                    {episode.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`Download ${episode.title}`}
                    onClick={() => download.mutate({ url: episode.url, title: episode.title })}
                  >
                    <Download className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-2 flex gap-1">
        <Input
          value={radioSearch}
          onChange={(event) => setRadioSearch(event.target.value)}
          placeholder="Radio directory search"
          aria-label="Radio directory search"
        />
        <Button size="sm" variant="outline" onClick={() => setRadioEnabled(true)}>
          <Radio /> Browse
        </Button>
      </div>
      {radio.error ? <p className="mt-1 text-xs text-destructive">{radio.error.message}</p> : null}
      {(radio.data?.stations ?? []).slice(0, 20).map((station) => (
        <button
          key={`${station.name}-${station.url}`}
          type="button"
          className="block w-full truncate px-1 py-0.5 text-left text-xs hover:bg-accent"
          onClick={() => onPlayUrl(station.url)}
        >
          {station.name}
          {station.genre ? ` · ${station.genre}` : ''}
          {station.bitrateKbps ? ` · ${station.bitrateKbps} kbps` : ''}
        </button>
      ))}

      {(relays.data ?? []).length > 0 ? (
        <div className="mt-2">
          <p className="text-xs font-medium text-muted-foreground">Active relays</p>
          {(relays.data ?? []).map((relay) => (
            <div key={relay.id} className="flex items-center gap-1 text-xs">
              <span className="flex-1 truncate">
                {relay.kind} · {relay.url}
              </span>
              <button
                type="button"
                aria-label="Stop relay"
                onClick={() => stopRelay.mutate({ id: relay.id })}
              >
                <Square className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
