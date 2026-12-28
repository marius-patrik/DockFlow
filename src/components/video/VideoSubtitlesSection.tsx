import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Captions, Download, KeyRound, Search, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { FormErrorSummary, focusFormField, RequiredMark } from '@/components/FormErrorSummary';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { useSetting } from '@/lib/settings';
import { subtitleProviderErrors } from '@/lib/subtitle-provider-errors';
import { subtitleSearchErrors } from '@/lib/subtitle-search-errors';
import { useTRPC } from '@/lib/trpc';
import { metadataFetchAllowed } from '@/lib/video-privacy';
import {
  type Cue,
  editCue,
  isSdhTrack,
  mergeCues,
  normalizeSubtitleStyle,
  SUBTITLE_CHARSETS,
  type SubtitlePreferences,
  type SubtitleStyle,
  shiftCues,
  splitCue,
  validateCues,
} from '@/lib/video-subtitles';

export interface PanelSubtitleTrack {
  index: number;
  codec: string;
  language: string | null;
  title: string | null;
  isDefault?: boolean;
  isForced?: boolean;
  bitmap?: boolean;
  ass: boolean;
  vttUrl: string;
  assUrl: string | null;
}

/**
 * Video slice 10 sidebar section (parity §7): embedded track switch /
 * disable + dual secondary, external file load (all formats, charset
 * override), auto-load beside media, language/forced/SDH preferences,
 * text styling + position, cue editor (shift/split/merge/edit/export),
 * provider search/download by hash, extract + save-alongside, and
 * CC/teletext/font status. Playback state stays panel-owned.
 */
export function VideoSubtitlesSection({
  currentPath,
  tracks,
  subtitleIndex,
  secondaryIndex,
  onSelect,
  onSelectSecondary,
  onExternalVtt,
  style,
  onStyle,
  prefs,
  onPrefs,
}: {
  currentPath: string;
  tracks: PanelSubtitleTrack[];
  subtitleIndex: number | null;
  secondaryIndex: number | null;
  onSelect: (track: PanelSubtitleTrack | null) => void;
  onSelectSecondary: (track: PanelSubtitleTrack | null) => void;
  onExternalVtt: (vtt: string, label: string) => void;
  style: SubtitleStyle;
  onStyle: (style: SubtitleStyle) => void;
  prefs: SubtitlePreferences;
  onPrefs: (prefs: SubtitlePreferences) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [externalPath, setExternalPath] = useState('');
  const [charset, setCharset] = useState<string>('');
  const [languages, setLanguages] = useState(prefs.languages.join(', '));
  const [cues, setCues] = useState<Cue[]>([]);
  const [cueLabel, setCueLabel] = useState('');
  const [selectedCue, setSelectedCue] = useState(0);
  const [shiftMs, setShiftMs] = useState('500');
  const [query, setQuery] = useState('');
  const [providerKey, setProviderKey] = useState('');
  const [providerUser, setProviderUser] = useState('');
  const [providerPassword, setProviderPassword] = useState('');
  const [status, setStatus] = useState<string[]>([]);
  const [externalSubmitted, setExternalSubmitted] = useState(false);
  const [providerSubmitted, setProviderSubmitted] = useState(false);
  const [searchSubmitted, setSearchSubmitted] = useState(false);
  const onError = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : 'Subtitle action failed');
  const disabled = !currentPath;

  const applyCues = (next: Cue[], label: string) => {
    setCues(next);
    setCueLabel(label);
    setSelectedCue(0);
  };
  const loadExternal = useMutation(
    trpc.video.subtitleFile.mutationOptions({
      onSuccess: (result) => {
        applyCues(result.cues, result.path);
        onExternalVtt(result.vtt, result.path);
        toast.success(
          `Subtitles loaded (${result.format}, ${result.charset}${result.detectedCharset ? ' detected' : ''}, ${result.cues.length} cues)`,
        );
      },
      onError,
    }),
  );
  const autoLoad = useMutation(
    trpc.video.subtitleAutoLoad.mutationOptions({
      onSuccess: (result) => {
        if (result.best) {
          applyCues(result.best.cues, result.best.path);
          onExternalVtt(result.best.vtt, result.best.path);
          toast.success(`Auto-loaded ${result.best.path}`);
        } else toast.add({ title: 'No subtitle file beside this media.' });
        setStatus(
          result.candidates.map(
            (c) =>
              `${c.path} — ${c.language ?? 'unknown language'}${c.forced ? ', forced' : ''}${c.sdh ? ', SDH' : ''}`,
          ),
        );
      },
      onError,
    }),
  );
  const info = useMutation(
    trpc.video.subtitleInfo.mutationOptions({
      onSuccess: (result) =>
        setStatus([
          `Movie hash ${result.hash}`,
          ...result.captions.notes,
          result.captions.cea608 || result.captions.cea708
            ? 'CEA captions embedded — use Extract captions.'
            : 'No CEA-608/708 captions detected.',
          result.captions.teletext
            ? 'Teletext subtitles present (stated; text-page extraction depends on ffmpeg exposure).'
            : 'No teletext subtitles.',
        ]),
      onError,
    }),
  );
  const extract = useMutation(
    trpc.video.subtitleExtract.mutationOptions({
      onSuccess: (result) => download(result.fileName, result.content),
      onError,
    }),
  );
  const extractCaptions = useMutation(
    trpc.video.subtitleExtractCaptions.mutationOptions({
      onSuccess: (result) => download('captions.srt', result.content),
      onError,
    }),
  );
  const save = useMutation(
    trpc.video.subtitleSave.mutationOptions({
      onSuccess: (result) => toast.success(`Saved ${result.path}`),
      onError,
    }),
  );
  const search = useMutation(trpc.video.subtitleSearch.mutationOptions({ onError }));
  const networkFetchOptIn = useSetting<boolean>('video.networkMetadataFetch');
  const providerAllowed = metadataFetchAllowed('subtitle', networkFetchOptIn === true);
  const providerGate = () => {
    if (providerAllowed) return true;
    toast.error(
      'Network metadata fetching is off. Enable it in Video → Privacy & safety to use the subtitle provider.',
    );
    return false;
  };
  const providerStatus = useQuery(trpc.video.subtitleProviderStatus.queryOptions());
  const invalidateProvider = () =>
    queryClient.invalidateQueries({ queryKey: trpc.video.subtitleProviderStatus.queryKey() });
  const saveProvider = useMutation(
    trpc.video.subtitleProviderSet.mutationOptions({
      onSuccess: () => {
        setProviderKey('');
        setProviderUser('');
        setProviderPassword('');
        void invalidateProvider();
        toast.success(t('video.privacy.providerSaved'));
      },
      onError,
    }),
  );
  const clearProvider = useMutation(
    trpc.video.subtitleProviderClear.mutationOptions({
      onSuccess: () => {
        void invalidateProvider();
        toast.success(t('video.privacy.providerCleared'));
      },
      onError,
    }),
  );
  const provider = providerStatus.data;
  const providerStatusText = !provider
    ? t('video.privacy.providerChecking')
    : provider.downloadConfigured
      ? t('video.privacy.providerReadyDownload', {
          source: t(
            provider.apiKeySource === 'user'
              ? 'video.privacy.providerSourceUser'
              : 'video.privacy.providerSourceServer',
          ),
        })
      : provider.searchConfigured
        ? t('video.privacy.providerReadySearch', {
            source: t(
              provider.apiKeySource === 'user'
                ? 'video.privacy.providerSourceUser'
                : 'video.privacy.providerSourceServer',
            ),
          })
        : t('video.privacy.providerNotConfigured');
  const downloadProvider = useMutation(
    trpc.video.subtitleDownload.mutationOptions({
      onSuccess: (result) => {
        onExternalVtt(result.vtt, result.path);
        toast.success(`Downloaded subtitles saved as ${result.path}`);
      },
      onError,
    }),
  );

  const download = (fileName: string, content: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const trackLabel = (track: PanelSubtitleTrack) =>
    `${track.language ?? 'und'} · ${track.title ?? track.codec}${track.isForced ? ' · forced' : ''}${isSdhTrack(track) ? ' · SDH' : ''}${track.bitmap ? ' · bitmap (burn-in)' : ''}`;
  const externalErrors = externalSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'video-subtitle-external-path',
            label: 'External subtitle path',
            value: externalPath,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitExternal = () => {
    setExternalSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'video-subtitle-external-path',
          label: 'External subtitle path',
          value: externalPath,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    loadExternal.mutate({
      path: externalPath.trim(),
      charset: (charset || null) as never,
      fps: 25,
    });
  };
  const providerErrors = providerSubmitted
    ? subtitleProviderErrors({
        apiKey: providerKey,
        username: providerUser,
        password: providerPassword,
      })
    : [];
  const submitProvider = () => {
    setProviderSubmitted(true);
    const errors = subtitleProviderErrors({
      apiKey: providerKey,
      username: providerUser,
      password: providerPassword,
    });
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    saveProvider.mutate({
      ...(providerKey.trim() ? { apiKey: providerKey.trim() } : {}),
      ...(providerUser.trim() ? { username: providerUser.trim() } : {}),
      ...(providerPassword ? { password: providerPassword } : {}),
    });
  };
  const searchErrors = searchSubmitted
    ? subtitleSearchErrors({ query, hasMedia: Boolean(currentPath) })
    : [];
  const submitSearch = () => {
    setSearchSubmitted(true);
    const errors = subtitleSearchErrors({ query, hasMedia: Boolean(currentPath) });
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    if (!providerGate()) return;
    search.mutate({
      query,
      mediaPath: currentPath || null,
      languages: prefs.languages,
      preferSdh: prefs.preferSdh,
    });
  };
  const issues = validateCues(cues);
  const cue = cues[selectedCue];

  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <Captions className="size-3.5" /> Subtitles
      </h3>

      <div className="flex flex-col gap-1">
        <Button
          size="sm"
          variant={subtitleIndex === null ? 'default' : 'outline'}
          onClick={() => onSelect(null)}
        >
          Off
        </Button>
        {tracks.map((track) => (
          <div key={track.index} className="flex gap-1">
            <Button
              size="sm"
              className="min-w-0 flex-1 justify-start"
              variant={subtitleIndex === track.index ? 'default' : 'outline'}
              disabled={track.bitmap}
              onClick={() => onSelect(track)}
            >
              <span className="truncate">{trackLabel(track)}</span>
            </Button>
            <Button
              size="sm"
              variant={secondaryIndex === track.index ? 'default' : 'outline'}
              disabled={track.bitmap || track.ass}
              title="Dual subtitle (secondary track)"
              onClick={() => onSelectSecondary(secondaryIndex === track.index ? null : track)}
            >
              2nd
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={disabled || track.bitmap}
              title="Extract track to SRT"
              onClick={() =>
                extract.mutate({ path: currentPath, streamIndex: track.index, format: 'srt' })
              }
            >
              <Download className="size-3.5" />
            </Button>
          </div>
        ))}
        {tracks.length === 0 ? (
          <p className="text-xs text-muted-foreground">No embedded subtitle tracks.</p>
        ) : null}
      </div>

      <div className="flex gap-1">
        <Input
          value={languages}
          onChange={(event) => setLanguages(event.target.value)}
          placeholder="Preferred languages, e.g. cs, en"
          aria-label="Preferred subtitle languages"
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            onPrefs({
              ...prefs,
              languages: languages.split(/[,\s]+/).filter(Boolean),
            })
          }
        >
          Apply
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant={prefs.preferForced ? 'default' : 'outline'}
          onClick={() => onPrefs({ ...prefs, preferForced: !prefs.preferForced })}
        >
          Prefer forced
        </Button>
        <Button
          size="sm"
          variant={prefs.preferSdh ? 'default' : 'outline'}
          onClick={() => onPrefs({ ...prefs, preferSdh: !prefs.preferSdh })}
        >
          Prefer SDH
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || autoLoad.isPending}
          onClick={() =>
            autoLoad.mutate({
              mediaPath: currentPath,
              preferredLanguages: prefs.languages,
              loadBest: true,
            })
          }
        >
          <Wand2 className="size-3.5" /> Auto-load
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || info.isPending}
          onClick={() => info.mutate({ path: currentPath })}
        >
          CC / fonts
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || extractCaptions.isPending}
          onClick={() => extractCaptions.mutate({ path: currentPath })}
        >
          Extract captions
        </Button>
      </div>

      <FormErrorSummary errors={externalErrors} />
      <div className="flex items-end gap-1">
        <label className="grid flex-1 gap-0.5" htmlFor="video-subtitle-external-path">
          <span className="text-xs text-muted-foreground">
            External subtitle path
            <RequiredMark />
          </span>
          <Input
            id="video-subtitle-external-path"
            value={externalPath}
            onChange={(event) => setExternalPath(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && submitExternal()}
            placeholder="External subtitle path (.srt/.ass/.sub/.ttml…)"
            aria-required
            aria-invalid={externalErrors[0] ? true : undefined}
            aria-describedby={externalErrors[0] ? 'video-subtitle-external-path-error' : undefined}
          />
          {externalErrors[0] ? (
            <span id="video-subtitle-external-path-error" className="text-xs text-destructive">
              {externalErrors[0].message}
            </span>
          ) : null}
        </label>
        <select
          value={charset}
          onChange={(event) => setCharset(event.target.value)}
          aria-label="Subtitle charset"
          className="rounded-md border bg-background px-1 text-xs"
        >
          <option value="">Auto charset</option>
          {SUBTITLE_CHARSETS.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="outline"
          disabled={loadExternal.isPending}
          onClick={submitExternal}
        >
          Load
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-1 text-xs">
        <div className="flex items-center justify-between gap-1">
          Size %
          <NumericInput
            id="video-subtitle-size"
            min={50}
            max={300}
            aria-label="Subtitle size percent"
            value={style.fontSizePercent}
            onChange={(fontSizePercent) =>
              onStyle(normalizeSubtitleStyle({ ...style, fontSizePercent }))
            }
          />
        </div>
        <div className="flex items-center justify-between gap-1">
          Bottom %
          <NumericInput
            id="video-subtitle-bottom"
            min={0}
            max={45}
            aria-label="Subtitle bottom offset percent"
            value={style.bottomOffsetPercent}
            onChange={(bottomOffsetPercent) =>
              onStyle(normalizeSubtitleStyle({ ...style, bottomOffsetPercent }))
            }
          />
        </div>
        <div className="flex items-center justify-between gap-1">
          Text
          <ColorPicker
            compact
            value={style.color}
            label="Subtitle text colour"
            onChange={(color) => onStyle(normalizeSubtitleStyle({ ...style, color }))}
          />
        </div>
        <div className="flex items-center justify-between gap-1">
          Background
          <ColorPicker
            compact
            value={style.backgroundColor}
            label="Subtitle background colour"
            onChange={(backgroundColor) =>
              onStyle(normalizeSubtitleStyle({ ...style, backgroundColor }))
            }
          />
        </div>
        <div className="flex items-center justify-between gap-1">
          BG opacity
          <NumericInput
            id="video-subtitle-bg-opacity"
            step={0.05}
            min={0}
            max={1}
            aria-label="Subtitle background opacity"
            value={style.backgroundOpacity}
            onChange={(backgroundOpacity) =>
              onStyle(normalizeSubtitleStyle({ ...style, backgroundOpacity }))
            }
          />
        </div>
        <div className="flex items-center justify-between gap-1">
          Outline px
          <NumericInput
            id="video-subtitle-outline"
            min={0}
            max={4}
            aria-label="Subtitle outline width px"
            value={style.outlineWidthPx}
            onChange={(outlineWidthPx) =>
              onStyle(normalizeSubtitleStyle({ ...style, outlineWidthPx }))
            }
          />
        </div>
      </div>
      <div className="flex gap-1">
        <Input
          value={style.fontFamily}
          onChange={(e) =>
            onStyle(normalizeSubtitleStyle({ ...style, fontFamily: e.target.value }))
          }
          aria-label="Subtitle font family"
        />
        <Button
          size="sm"
          variant={style.bold ? 'default' : 'outline'}
          onClick={() => onStyle(normalizeSubtitleStyle({ ...style, bold: !style.bold }))}
        >
          Bold
        </Button>
      </div>

      {cues.length > 0 ? (
        <div className="flex flex-col gap-1">
          <p className="truncate text-xs text-muted-foreground">
            Editor: {cueLabel} · {cues.length} cues
            {issues.length ? ` · ${issues.length} issue(s)` : ''}
          </p>
          <div className="flex gap-1">
            <NumericInput
              id="video-subtitle-cue-number"
              value={selectedCue + 1}
              min={1}
              max={cues.length}
              onChange={(cueNumber) => setSelectedCue(cueNumber - 1)}
              aria-label="Cue number"
            />
            <Input
              value={shiftMs}
              onChange={(e) => setShiftMs(e.target.value)}
              aria-label="Shift milliseconds"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCues(shiftCues(cues, Number(shiftMs || 0) / 1000))}
            >
              Shift ms
            </Button>
          </div>
          {cue ? (
            <>
              <div className="flex gap-1">
                <NumericInput
                  id="video-subtitle-cue-start"
                  step={0.1}
                  min={0}
                  value={cue.startSec}
                  onChange={(startSec) => setCues(editCue(cues, selectedCue, { startSec }))}
                  aria-label="Cue start seconds"
                />
                <NumericInput
                  id="video-subtitle-cue-end"
                  step={0.1}
                  min={0}
                  value={cue.endSec}
                  onChange={(endSec) => setCues(editCue(cues, selectedCue, { endSec }))}
                  aria-label="Cue end seconds"
                />
              </div>
              <textarea
                value={cue.text}
                onChange={(e) => setCues(editCue(cues, selectedCue, { text: e.target.value }))}
                aria-label="Cue text"
                className="min-h-16 rounded-md border bg-background px-2 py-1 text-sm"
              />
            </>
          ) : null}
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCues(splitCue(cues, selectedCue))}
            >
              Split
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCues(mergeCues(cues, selectedCue))}
            >
              Merge next
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={disabled || save.isPending}
              onClick={() =>
                save.mutate({
                  mediaPath: currentPath,
                  cues,
                  format: 'srt',
                  language: prefs.languages[0] ?? null,
                  overwrite: false,
                })
              }
            >
              Save alongside
            </Button>
            {(['srt', 'vtt', 'ass'] as const).map((format) => (
              <Button
                key={format}
                size="sm"
                variant="outline"
                onClick={() => {
                  void import('@/lib/video-subtitles').then((mod) =>
                    download(`subtitles.${format}`, mod.cuesToFormat(cues, format)),
                  );
                }}
              >
                Export {format.toUpperCase()}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <KeyRound className="size-3.5" /> {providerStatusText}
        </p>
        <FormErrorSummary errors={providerErrors} />
        <fieldset className="grid gap-1">
          <legend className="text-xs text-muted-foreground">
            Provider credentials
            <RequiredMark />
          </legend>
          <label className="grid gap-0.5" htmlFor="video-subtitle-provider-key">
            <span className="text-xs text-muted-foreground">
              {t('video.privacy.providerApiKey')}
            </span>
            <Input
              id="video-subtitle-provider-key"
              value={providerKey}
              onChange={(event) => setProviderKey(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitProvider()}
              placeholder={t('video.privacy.providerApiKey')}
              aria-invalid={providerErrors[0] ? true : undefined}
              aria-describedby={
                providerErrors[0] ? 'video-subtitle-provider-credentials-error' : undefined
              }
              type="password"
              autoComplete="off"
            />
          </label>
          <div className="flex gap-1">
            <label className="grid flex-1 gap-0.5" htmlFor="video-subtitle-provider-user">
              <span className="text-xs text-muted-foreground">
                {t('video.privacy.providerUsername')}
              </span>
              <Input
                id="video-subtitle-provider-user"
                value={providerUser}
                onChange={(event) => setProviderUser(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && submitProvider()}
                placeholder={t('video.privacy.providerUsername')}
                aria-invalid={providerErrors[0] ? true : undefined}
                aria-describedby={
                  providerErrors[0] ? 'video-subtitle-provider-credentials-error' : undefined
                }
                autoComplete="off"
              />
            </label>
            <label className="grid flex-1 gap-0.5" htmlFor="video-subtitle-provider-password">
              <span className="text-xs text-muted-foreground">
                {t('video.privacy.providerPassword')}
              </span>
              <Input
                id="video-subtitle-provider-password"
                value={providerPassword}
                onChange={(event) => setProviderPassword(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && submitProvider()}
                placeholder={t('video.privacy.providerPassword')}
                aria-invalid={providerErrors[0] ? true : undefined}
                aria-describedby={
                  providerErrors[0] ? 'video-subtitle-provider-credentials-error' : undefined
                }
                type="password"
                autoComplete="off"
              />
            </label>
          </div>
          {providerErrors[0] ? (
            <p id="video-subtitle-provider-credentials-error" className="text-xs text-destructive">
              {providerErrors[0].message}
            </p>
          ) : null}
        </fieldset>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={saveProvider.isPending}
            onClick={submitProvider}
          >
            {t('video.privacy.providerSave')}
          </Button>
          {provider?.userConfigured ? (
            <Button
              size="sm"
              variant="outline"
              disabled={clearProvider.isPending}
              onClick={() => clearProvider.mutate()}
            >
              {t('video.privacy.providerClear')}
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{t('video.privacy.providerHint')}</p>
      </div>

      <FormErrorSummary errors={searchErrors} />
      <div className="flex items-end gap-1">
        <label className="grid flex-1 gap-0.5" htmlFor="video-subtitle-search-query">
          <span className="text-xs text-muted-foreground">
            Provider search title
            {disabled ? <RequiredMark /> : null}
          </span>
          <Input
            id="video-subtitle-search-query"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && submitSearch()}
            placeholder="Provider search title (hash used too)"
            aria-required={disabled || undefined}
            aria-invalid={searchErrors[0] ? true : undefined}
            aria-describedby={searchErrors[0] ? 'video-subtitle-search-query-error' : undefined}
          />
          {searchErrors[0] ? (
            <span id="video-subtitle-search-query-error" className="text-xs text-destructive">
              {searchErrors[0].message}
            </span>
          ) : null}
        </label>
        <Button
          size="sm"
          variant="outline"
          aria-label="Search subtitle provider"
          disabled={search.isPending}
          onClick={submitSearch}
        >
          <Search className="size-3.5" />
        </Button>
      </div>
      {(search.data?.results ?? []).slice(0, 8).map((result) => (
        <div key={result.fileId} className="flex items-center gap-1 text-xs">
          <span className="min-w-0 flex-1 truncate">
            {result.language ?? 'und'} · {result.release || 'release'} · ↓{result.downloads} · ★
            {result.rating}
            {result.hashMatch ? ' · hash match' : ''}
            {result.hearingImpaired ? ' · SDH' : ''}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={disabled || downloadProvider.isPending}
            onClick={() => {
              if (!providerGate()) return;
              downloadProvider.mutate({
                fileId: result.fileId,
                mediaPath: currentPath,
                language: result.language,
                overwrite: false,
              });
            }}
          >
            Get
          </Button>
        </div>
      ))}
      {status.map((line) => (
        <p key={line} className="text-xs text-muted-foreground">
          {line}
        </p>
      ))}
    </section>
  );
}
