import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Globe, Play, Radio, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { normalizeCacheSettings } from '@/lib/normalize-cache-settings';
import { normalizeReconnectPolicy } from '@/lib/normalize-reconnect-policy';
import { selectQualityVariant } from '@/lib/select-quality-variant';
import { useTRPC } from '@/lib/trpc';
import { DEFAULT_CACHE, DEFAULT_RECONNECT } from '@/lib/video-streaming';

/**
 * Video slice 5 network section: probe any stream/feed URL (HLS/DASH
 * ladder, podcast episodes), browse the Icecast radio directory, and
 * manage live server relays (RTSP/RTMP/SRT/UDP/FTP → HLS). Playback
 * routing itself lives in the panel's openNetworkUrl.
 */
export function VideoNetworkSection({
  currentPath,
  onPlayUrl,
  onPlayPath,
}: {
  currentPath: string;
  onPlayUrl: (url: string) => void;
  onPlayPath: (path: string) => void;
}) {
  const { t } = useTranslation();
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
  // Slice 15: advanced-open options + cache/reconnect settings.
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [referrer, setReferrer] = useState('');
  const [cookie, setCookie] = useState('');
  const [userAgent, setUserAgent] = useState('');
  const [proxyUrl, setProxyUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [cache, setCache] = useState(DEFAULT_CACHE);
  const [reconnect, setReconnect] = useState(DEFAULT_RECONNECT);
  const [qualityCap, setQualityCap] = useState<number | null>(null);
  const [sapText, setSapText] = useState('');
  const [upnpUrl, setUpnpUrl] = useState('');
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      const raw = readScopedMirror('dockflow.video.streamingSettings');
      if (raw) {
        const parsed = JSON.parse(raw) as { cache?: unknown; reconnect?: unknown };
        setCache(normalizeCacheSettings(parsed.cache as never));
        setReconnect(normalizeReconnectPolicy(parsed.reconnect as never));
      }
    } catch {
      // Junk settings fall back to stock defaults.
    }
  }, []);
  const persistSettings = (nextCache: typeof cache, nextReconnect: typeof reconnect) => {
    setCache(nextCache);
    setReconnect(nextReconnect);
    writeScopedMirror(
      'dockflow.video.streamingSettings',
      JSON.stringify({ cache: nextCache, reconnect: nextReconnect }),
    );
  };
  const advancedHeaders = () => ({
    ...(referrer ? { referer: referrer } : {}),
    ...(cookie ? { cookie } : {}),
    ...(userAgent ? { 'user-agent': userAgent } : {}),
  });
  const digestProbe = useMutation(
    trpc.video.digestProbe.mutationOptions({
      onSuccess: (data) =>
        toast.add({
          title: `HTTP ${data.status}${data.authUsed !== 'none' ? ` (${data.authUsed} auth)` : ''}${data.proxyApplied ? ' via proxy' : ''}`,
        }),
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const pageProbe = useMutation(
    trpc.video.pageUrlProbe.mutationOptions({
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const sap = useMutation(trpc.video.sapParse.mutationOptions());
  const upnp = useMutation(
    trpc.video.upnpBrowse.mutationOptions({
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const frame = useMutation(
    trpc.video.frameAnalysis.mutationOptions({
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const quality = result?.hls
    ? selectQualityVariant(result.hls.variants, {
        mode: qualityCap ? 'cap' : 'auto',
        maxHeight: qualityCap,
        maxBandwidth: null,
        exactUri: null,
      })
    : null;

  const fieldErrors = (key: string, fieldId: string, label: string, value: string) =>
    submitted[key] ? validateRequiredText([{ fieldId, label, value }], t('formFieldRequired')) : [];
  const urlErrors = fieldErrors('url', 'video-network-url', 'Stream or feed URL', url);
  const upnpErrors = fieldErrors(
    'upnp',
    'video-network-upnp-url',
    'UPnP device description URL',
    upnpUrl,
  );
  const sapErrors = fieldErrors('sap', 'video-network-sap', 'SAP/SDP announcement', sapText);
  const requireField = (key: string, fieldId: string, label: string, value: string): boolean => {
    setSubmitted((prev) => ({ ...prev, [key]: true }));
    const first = firstFormErrorFieldId(
      validateRequiredText([{ fieldId, label, value }], t('formFieldRequired')),
    );
    if (first) {
      focusFormField(first);
      return false;
    }
    return true;
  };
  const requireUrl = () => requireField('url', 'video-network-url', 'Stream or feed URL', url);
  const submitPlayUrl = () => {
    if (requireUrl()) onPlayUrl(url.trim());
  };

  return (
    <section>
      <h3 className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Globe className="size-4" /> Network
      </h3>
      <FormErrorSummary errors={urlErrors} />
      <label htmlFor="video-network-url" className="mt-1 block text-xs text-muted-foreground">
        Stream or feed URL
        <RequiredMark />
      </label>
      <div className="mt-1 flex gap-1">
        <Input
          id="video-network-url"
          aria-required
          aria-invalid={urlErrors[0] ? true : undefined}
          aria-describedby={urlErrors[0] ? 'video-network-url-error' : undefined}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && submitPlayUrl()}
          placeholder="rtsp://, https://…m3u8, podcast feed"
          aria-label="Stream or feed URL"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={probe.isPending}
          onClick={() => {
            if (requireUrl()) probe.mutate({ url: url.trim(), headers: advancedHeaders() });
          }}
        >
          Probe
        </Button>
        <Button size="sm" onClick={submitPlayUrl}>
          <Play /> Play
        </Button>
      </div>
      {urlErrors[0] ? (
        <p id="video-network-url-error" className="mt-1 text-xs text-destructive">
          {urlErrors[0].message}
        </p>
      ) : null}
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
            <Tip key={variant.uri} content="Play this variant only (manual quality override)">
              <Button
                variant="row"
                size="sm"
                type="button"
                className="block w-full text-start tabular-nums hover:bg-accent"
                onClick={() => onPlayUrl(variant.uri)}
              >
                {variant.height ? `${variant.height}p` : 'variant'}
                {variant.bandwidth ? ` · ${Math.round(variant.bandwidth / 1000)} kbps` : ''}
                {variant.codecs ? ` · ${variant.codecs}` : ''}
                {quality?.chosen?.uri === variant.uri ? ' · capped pick' : ''}
              </Button>
            </Tip>
          ))}
          {result.hls && result.hls.variants.length > 1 ? (
            <label className="mt-1 flex items-center gap-1">
              Quality cap
              <ChoiceSelect
                aria-label="Manual quality cap"
                className="bg-transparent"
                value={qualityCap ?? ''}
                onValueChange={(event) => setQualityCap(event ? Number(event) : null)}
              >
                <option value="">Auto (ABR)</option>
                {[360, 480, 720, 1080, 2160].map((height) => (
                  <option key={height} value={height}>
                    ≤{height}p
                  </option>
                ))}
              </ChoiceSelect>
              {quality?.chosen ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onPlayUrl(quality.chosen?.uri ?? '')}
                >
                  Play capped
                </Button>
              ) : null}
            </label>
          ) : null}
          {result.podcast ? (
            <div className="mt-1">
              <p className="font-medium text-foreground">{result.podcast.title}</p>
              {result.podcast.episodes.slice(0, 20).map((episode) => (
                <div key={episode.guid ?? episode.url} className="flex items-center gap-1 py-0.5">
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    className="flex-1 truncate text-start hover:bg-accent"
                    onClick={() => onPlayUrl(episode.url)}
                  >
                    {episode.title}
                  </Button>
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    aria-label={`Download ${episode.title}`}
                    onClick={() => download.mutate({ url: episode.url, title: episode.title })}
                  >
                    <Download className="size-3.5" />
                  </Button>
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
        <Button
          variant="row"
          size="sm"
          key={`${station.name}-${station.url}`}
          type="button"
          className="block w-full truncate px-1 py-0.5 text-start text-xs hover:bg-accent"
          onClick={() => onPlayUrl(station.url)}
        >
          {station.name}
          {station.genre ? ` · ${station.genre}` : ''}
          {station.bitrateKbps ? ` · ${station.bitrateKbps} kbps` : ''}
        </Button>
      ))}

      {(relays.data ?? []).length > 0 ? (
        <div className="mt-2">
          <p className="text-xs font-medium text-muted-foreground">Active relays</p>
          {(relays.data ?? []).map((relay) => (
            <div key={relay.id} className="flex items-center gap-1 text-xs">
              <span className="flex-1 truncate">
                {relay.kind} · {relay.url}
              </span>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label="Stop relay"
                onClick={() => stopRelay.mutate({ id: relay.id })}
              >
                <Square className="size-3.5" />
              </Button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-2">
        <Button
          variant="plain"
          size="none"
          type="button"
          className="text-xs font-medium text-muted-foreground hover:text-foreground"
          onClick={() => setAdvancedOpen((open) => !open)}
        >
          {advancedOpen ? '▾' : '▸'} Advanced open, cache & frame handling
        </Button>
        {advancedOpen ? (
          <div className="mt-1 flex flex-col gap-1 text-xs">
            <Input
              value={referrer}
              onChange={(e) => setReferrer(e.target.value)}
              placeholder="Referrer override"
              aria-label="Referrer override"
            />
            <Input
              value={cookie}
              onChange={(e) => setCookie(e.target.value)}
              placeholder="Cookie header (per-open, never stored)"
              aria-label="Cookie header"
            />
            <Input
              value={userAgent}
              onChange={(e) => setUserAgent(e.target.value)}
              placeholder="User-Agent override"
              aria-label="User-Agent override"
            />
            <Input
              value={proxyUrl}
              onChange={(e) => setProxyUrl(e.target.value)}
              placeholder="Proxy http:// or socks5:// (optional)"
              aria-label="Proxy URL"
            />
            <div className="flex gap-1">
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username (basic/digest)"
                aria-label="Stream username"
              />
              <Input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                type="password"
                aria-label="Stream password"
              />
            </div>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="outline"
                disabled={digestProbe.isPending}
                onClick={() => {
                  if (!requireUrl()) return;
                  digestProbe.mutate({
                    url: url.trim(),
                    headers: advancedHeaders(),
                    referrer: referrer || undefined,
                    cookie: cookie || undefined,
                    userAgent: userAgent || undefined,
                    proxyUrl: proxyUrl || undefined,
                    username: username || undefined,
                    password: password || undefined,
                  });
                }}
              >
                Test auth/proxy
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pageProbe.isPending}
                onClick={() => {
                  if (requireUrl()) pageProbe.mutate({ url: url.trim() });
                }}
              >
                Page URL formats
              </Button>
            </div>
            {pageProbe.data ? (
              <div>
                <p className="text-muted-foreground">
                  {pageProbe.data.title ?? pageProbe.data.site} · {pageProbe.data.note}
                </p>
                {pageProbe.data.formats
                  .filter((format) => format.height)
                  .slice(-8)
                  .map((format) => (
                    <Button
                      variant="row"
                      size="sm"
                      key={format.formatId + format.url}
                      type="button"
                      className="block w-full truncate text-start hover:bg-accent"
                      onClick={() => onPlayUrl(format.url)}
                    >
                      {format.height}p {format.ext ?? ''} {format.vcodec ?? ''}
                      {format.acodec && format.acodec !== 'none' ? ' + audio' : ' (video only)'}
                    </Button>
                  ))}
              </div>
            ) : null}
            {(
              [
                ['liveMs', 'Live cache ms'],
                ['fileMs', 'File cache ms'],
                ['discMs', 'Disc cache ms'],
                ['networkMs', 'Network cache ms'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1">
                <span className="w-28 shrink-0">{label}</span>
                <input
                  type="range"
                  min={0}
                  max={10000}
                  step={100}
                  value={cache[key]}
                  aria-label={label}
                  onChange={(e) =>
                    persistSettings(
                      normalizeCacheSettings({ ...cache, [key]: Number(e.target.value) }),
                      reconnect,
                    )
                  }
                />
                <span className="tabular-nums">{cache[key]}</span>
              </label>
            ))}
            <label className="flex items-center gap-1">
              <span className="w-28 shrink-0">Reconnect retries</span>
              <input
                type="range"
                min={0}
                max={20}
                value={reconnect.maxRetries}
                aria-label="Reconnect retries"
                onChange={(e) =>
                  persistSettings(
                    cache,
                    normalizeReconnectPolicy({ ...reconnect, maxRetries: Number(e.target.value) }),
                  )
                }
              />
              <span className="tabular-nums">{reconnect.maxRetries}</span>
            </label>
            <FormErrorSummary errors={upnpErrors} />
            <label htmlFor="video-network-upnp-url" className="text-muted-foreground">
              UPnP device description URL
              <RequiredMark />
            </label>
            <div className="flex gap-1">
              <Input
                id="video-network-upnp-url"
                aria-required
                aria-invalid={upnpErrors[0] ? true : undefined}
                aria-describedby={upnpErrors[0] ? 'video-network-upnp-url-error' : undefined}
                value={upnpUrl}
                onChange={(e) => setUpnpUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    requireField(
                      'upnp',
                      'video-network-upnp-url',
                      'UPnP device description URL',
                      upnpUrl,
                    )
                  )
                    upnp.mutate({ descriptionUrl: upnpUrl.trim(), objectId: '0' });
                }}
                placeholder="UPnP device description URL"
                aria-label="UPnP device description URL"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={upnp.isPending}
                onClick={() => {
                  if (
                    requireField(
                      'upnp',
                      'video-network-upnp-url',
                      'UPnP device description URL',
                      upnpUrl,
                    )
                  )
                    upnp.mutate({ descriptionUrl: upnpUrl.trim(), objectId: '0' });
                }}
              >
                Browse DLNA
              </Button>
            </div>
            {upnpErrors[0] ? (
              <p id="video-network-upnp-url-error" className="text-destructive">
                {upnpErrors[0].message}
              </p>
            ) : null}
            {upnp.data ? (
              <div>
                <p className="text-muted-foreground">
                  {upnp.data.device.friendlyName ?? 'UPnP device'}
                  {upnp.data.note ? ` · ${upnp.data.note}` : ''}
                </p>
                {upnp.data.items.map((item) =>
                  item.kind === 'container' ? (
                    <Button
                      variant="row"
                      size="sm"
                      key={item.id}
                      type="button"
                      className="block w-full truncate text-start hover:bg-accent"
                      onClick={() =>
                        upnp.mutate({ descriptionUrl: upnpUrl.trim(), objectId: item.id })
                      }
                    >
                      📁 {item.title}
                      {item.childCount != null ? ` (${item.childCount})` : ''}
                    </Button>
                  ) : item.resourceUrl ? (
                    <Button
                      variant="row"
                      size="sm"
                      key={item.id}
                      type="button"
                      className="block w-full truncate text-start hover:bg-accent"
                      onClick={() => onPlayUrl(item.resourceUrl!)}
                    >
                      {item.title}
                    </Button>
                  ) : (
                    <p key={item.id} className="truncate">
                      {item.title}
                    </p>
                  ),
                )}
              </div>
            ) : null}
            <FormErrorSummary errors={sapErrors} />
            <label htmlFor="video-network-sap" className="text-muted-foreground">
              SAP/SDP announcement
              <RequiredMark />
            </label>
            <Textarea
              id="video-network-sap"
              aria-required
              aria-invalid={sapErrors[0] ? true : undefined}
              aria-describedby={sapErrors[0] ? 'video-network-sap-error' : undefined}
              value={sapText}
              onChange={(e) => setSapText(e.target.value)}
              onKeyDown={(e) => {
                if (
                  (e.metaKey || e.ctrlKey) &&
                  e.key === 'Enter' &&
                  requireField('sap', 'video-network-sap', 'SAP/SDP announcement', sapText)
                )
                  sap.mutate({ text: sapText });
              }}
              placeholder="Paste a SAP/SDP announcement"
              aria-label="SAP SDP announcement"
              className="min-h-14 rounded border bg-transparent p-1"
            />
            {sapErrors[0] ? (
              <p id="video-network-sap-error" className="text-destructive">
                {sapErrors[0].message}
              </p>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              disabled={sap.isPending}
              onClick={() => {
                if (requireField('sap', 'video-network-sap', 'SAP/SDP announcement', sapText))
                  sap.mutate({ text: sapText });
              }}
            >
              Parse SAP sessions
            </Button>
            {(sap.data?.sessions ?? []).map((session) => (
              <Button
                variant="row"
                size="sm"
                key={session.url + session.name}
                type="button"
                className="block w-full truncate text-start hover:bg-accent"
                onClick={() => onPlayUrl(session.url)}
              >
                {session.name} · {session.url}
                {session.codec ? ` · ${session.codec}` : ''}
              </Button>
            ))}
            <Button
              size="sm"
              variant="outline"
              disabled={!currentPath || frame.isPending}
              onClick={() =>
                frame.mutate({
                  path: currentPath,
                  deinterlace: 'auto',
                  fieldOrderOverride: 'auto',
                  doubleRate: false,
                  decimate: false,
                  refreshHz: 60,
                  driftMs: 0,
                })
              }
            >
              Analyse cadence of current file
            </Button>
            {frame.data ? (
              <p className="text-muted-foreground">
                {frame.data.analysis.recommendation} Decision: {frame.data.decision.mode} (
                {frame.data.decision.reason}).
                {frame.data.filters.length ? ` Filters: ${frame.data.filters.join(', ')}.` : ''}
                {frame.data.refresh ? ` ${frame.data.refresh.verdict}` : ''}
              </p>
            ) : null}
            <p className="text-muted-foreground">
              Discovery, renderer push and Chromecast/AirPlay pickers live in Cast &amp; DLNA below.
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
