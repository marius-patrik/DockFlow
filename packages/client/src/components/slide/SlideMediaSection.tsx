import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { breakMediaLink } from '@/lib/break-media-link';
import { classifyMediaSource } from '@/lib/classify-media-source';
import { makeMediaShape } from '@/lib/make-media-shape';
import { mediaInventory } from '@/lib/media-inventory';
import { parseWebVtt } from '@/lib/parse-web-vtt';
import { playbackPlan } from '@/lib/playback-plan';
import { searchStockVideos } from '@/lib/search-stock-videos';
import type { SlideDeck, SlideShape } from '@/lib/slide-model';
import { svgToShapes } from '@/lib/svg-to-shapes';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 w-full items-center justify-start gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-start text-xs font-medium whitespace-normal transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

export interface SlideMediaSectionProps {
  deck: SlideDeck;
  selected: SlideShape | null;
  onInsertShape: (shape: SlideShape) => void;
  onInsertShapes?: (shapes: SlideShape[]) => void;
  onShape: (id: string, patch: Partial<SlideShape>) => void;
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Media (slice 14, §3.6): insert, record, cameo, playback, captions. */
export function SlideMediaSection(props: SlideMediaSectionProps) {
  const { t } = useTranslation();
  const { deck, selected } = props;
  const [url, setUrl] = useState('');
  const [stockQuery, setStockQuery] = useState('');
  const [status, setStatus] = useState('');
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const isMedia = selected && ['video', 'audio', 'cameo'].includes(selected.kind);
  const inventory = mediaInventory(deck);
  const cls = url ? classifyMediaSource(url) : null;

  const insertFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 12_000_000) {
      setStatus(t('slide.mediaTooLarge', { defaultValue: 'Media over 12 MB — link it instead.' }));
      return;
    }
    const dataUrl = await readFile(file);
    if (file.type === 'image/gif')
      props.onInsertShape(makeMediaShape('gif', dataUrl, deck, file.name));
    else if (file.type === 'image/svg+xml') {
      const text = await file.text();
      const shapes = svgToShapes(text, deck);
      if (props.onInsertShapes) props.onInsertShapes(shapes);
      else for (const s of shapes) props.onInsertShape(s);
      setStatus(`${shapes.length} shapes`);
    } else {
      const mode = file.type.startsWith('audio/') ? 'audio' : 'video';
      props.onInsertShape({
        ...makeMediaShape(mode, dataUrl, deck, file.name),
        mediaMime: file.type,
      });
    }
  };

  const insertUrl = () => {
    if (!cls?.playable) {
      setStatus(cls?.reason ?? '');
      return;
    }
    const mode = cls.kind === 'directAudio' ? 'audio' : cls.kind === 'gif' ? 'gif' : 'video';
    props.onInsertShape({ ...makeMediaShape(mode, url, deck), mediaKind: 'online' });
    setUrl('');
  };

  const record = async (screen: boolean) => {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = screen
        ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
        : await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => chunksRef.current.push(e.data);
      recorder.onstop = async () => {
        for (const track of stream.getTracks()) track.stop();
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
        const dataUrl = await readFile(new File([blob], 'recording', { type: blob.type }));
        props.onInsertShape({
          ...makeMediaShape(
            screen ? 'video' : 'audio',
            dataUrl,
            deck,
            screen ? 'Screen recording' : 'Audio clip',
          ),
          mediaKind: screen ? 'screen' : 'recorded',
          mediaMime: blob.type,
        });
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setStatus(t('slide.mediaRecordDenied', { defaultValue: 'Recording permission denied.' }));
    }
  };

  const patch = (p: Partial<SlideShape>) => {
    if (selected) props.onShape(selected.id, p);
  };
  const num = (label: string, value: number, key: keyof SlideShape, step = 0.5) => (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <NumericInput
        className={inputClass}
        value={value}
        step={step}
        min={0}
        aria-label={label}
        onChange={(next) => patch({ [key]: next } as Partial<SlideShape>)}
      />
    </div>
  );
  const check = (label: string, value: boolean, key: keyof SlideShape) => (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => patch({ [key]: e.target.checked } as Partial<SlideShape>)}
      />
      {label}
    </label>
  );

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.media', { defaultValue: 'Media' })}</h3>
      <label className={buttonClass}>
        {t('slide.mediaFromDevice', { defaultValue: 'Video/audio/GIF/SVG from device…' })}
        <input
          type="file"
          accept="video/*,audio/*,image/gif,image/svg+xml"
          className="hidden"
          onChange={(e) => void insertFile(e.target.files?.[0])}
        />
      </label>
      <div className="flex gap-1">
        <input
          className={inputClass}
          placeholder={t('slide.mediaUrl', { defaultValue: 'YouTube/Vimeo/media URL…' })}
          aria-label={t('slide.mediaUrl', { defaultValue: 'YouTube/Vimeo/media URL…' })}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={insertUrl}
        >
          {t('slide.mediaInsert', { defaultValue: 'Insert' })}
        </Button>
      </div>
      {cls && <p className="text-xs text-muted-foreground">{cls.reason}</p>}
      <input
        className={inputClass}
        placeholder={t('slide.mediaStock', { defaultValue: 'Search stock videos…' })}
        aria-label={t('slide.mediaStock', { defaultValue: 'Search stock videos…' })}
        value={stockQuery}
        onChange={(e) => setStockQuery(e.target.value)}
      />
      {stockQuery &&
        searchStockVideos(stockQuery).map((s) => (
          <p key={s.category} className="text-xs text-muted-foreground">
            {s.category} — {s.status}
          </p>
        ))}
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => void record(false)}
        >
          {recording
            ? t('slide.mediaStop', { defaultValue: 'Stop recording' })
            : t('slide.mediaRecordAudio', { defaultValue: 'Record audio' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => void record(true)}
        >
          {t('slide.mediaScreenRecord', { defaultValue: 'Screen recording' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onInsertShape(makeMediaShape('cameo', '', deck))}
        >
          {t('slide.mediaCameo', { defaultValue: 'Cameo' })}
        </Button>
      </div>
      {status && <p className="text-xs text-muted-foreground">{status}</p>}

      {isMedia && selected && (
        <>
          <p className="text-xs text-muted-foreground">
            {selected.name} · {selected.mediaKind} · {playbackPlan(selected).effectiveDurationSec}s
          </p>
          <div className="grid grid-cols-2 gap-2">
            {num(
              t('slide.mediaDuration', { defaultValue: 'Duration (s)' }),
              selected.mediaDurationSec,
              'mediaDurationSec',
            )}
            {num(
              t('slide.mediaTrimStart', { defaultValue: 'Trim start (s)' }),
              selected.mediaTrimStartSec,
              'mediaTrimStartSec',
            )}
            {num(
              t('slide.mediaTrimEnd', { defaultValue: 'Trim end (s, 0=end)' }),
              selected.mediaTrimEndSec,
              'mediaTrimEndSec',
            )}
            {num(
              t('slide.mediaFadeIn', { defaultValue: 'Fade in (s)' }),
              selected.mediaFadeInSec,
              'mediaFadeInSec',
              0.1,
            )}
            {num(
              t('slide.mediaFadeOut', { defaultValue: 'Fade out (s)' }),
              selected.mediaFadeOutSec,
              'mediaFadeOutSec',
              0.1,
            )}
            {num(
              t('slide.mediaVolume', { defaultValue: 'Volume 0–1' }),
              selected.mediaVolume,
              'mediaVolume',
              0.05,
            )}
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t('slide.mediaStart', { defaultValue: 'Start' })}
            </span>
            <select
              className={inputClass}
              value={selected.mediaStart}
              onChange={(e) => patch({ mediaStart: e.target.value as SlideShape['mediaStart'] })}
            >
              <option value="onClick">
                {t('slide.mediaOnClick', { defaultValue: 'On click' })}
              </option>
              <option value="automatically">
                {t('slide.mediaAuto', { defaultValue: 'Automatically' })}
              </option>
              <option value="inClickSequence">
                {t('slide.mediaInSequence', { defaultValue: 'In click sequence' })}
              </option>
            </select>
          </label>
          {check(t('slide.mediaLoop', { defaultValue: 'Loop' }), selected.mediaLoop, 'mediaLoop')}
          {check(
            t('slide.mediaRewind', { defaultValue: 'Rewind after playing' }),
            selected.mediaRewind,
            'mediaRewind',
          )}
          {check(
            t('slide.mediaHide', { defaultValue: 'Hide when not playing' }),
            selected.mediaHideWhenNotPlaying,
            'mediaHideWhenNotPlaying',
          )}
          {check(
            t('slide.mediaAcross', { defaultValue: 'Play across slides' }),
            selected.mediaPlayAcrossSlides,
            'mediaPlayAcrossSlides',
          )}
          {check(
            t('slide.mediaMuted', { defaultValue: 'Mute' }),
            selected.mediaMuted,
            'mediaMuted',
          )}
          <label className={buttonClass}>
            {t('slide.mediaPoster', { defaultValue: 'Poster frame image…' })}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) patch({ mediaPosterDataUrl: await readFile(f) });
              }}
            />
          </label>
          {selected.mediaPosterDataUrl && (
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => patch({ mediaPosterDataUrl: undefined })}
            >
              {t('slide.mediaPosterReset', { defaultValue: 'Reset poster' })}
            </Button>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t('slide.mediaCaptions', { defaultValue: 'Captions (WebVTT)' })} (
              {parseWebVtt(selected.mediaCaptionsVtt).length})
            </span>
            <textarea
              className={inputClass}
              rows={3}
              value={selected.mediaCaptionsVtt}
              placeholder={'WEBVTT\n\n00:00.000 --> 00:02.000\nHello'}
              aria-label="Captions (WebVTT)"
              onChange={(e) => patch({ mediaCaptionsVtt: e.target.value })}
            />
          </label>
          {check(
            t('slide.mediaCaptionsShown', { defaultValue: 'Show captions' }),
            selected.mediaCaptionsShown,
            'mediaCaptionsShown',
          )}
          <input
            className={inputClass}
            placeholder={t('slide.mediaAlt', { defaultValue: 'Alt text' })}
            aria-label={t('slide.mediaAlt', { defaultValue: 'Alt text' })}
            value={selected.altText}
            onChange={(e) => patch({ altText: e.target.value })}
          />
          {selected.kind === 'cameo' && (
            <>
              <select
                aria-label={t('a11y.cameoShape')}
                className={inputClass}
                value={selected.cameoShape}
                onChange={(e) => patch({ cameoShape: e.target.value as SlideShape['cameoShape'] })}
              >
                {['rect', 'rounded', 'oval', 'circle'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                aria-label="Cameo effect"
                className={inputClass}
                value={selected.cameoEffect}
                onChange={(e) =>
                  patch({ cameoEffect: e.target.value as SlideShape['cameoEffect'] })
                }
              >
                {['none', 'blurBackground', 'softEdges', 'grayscale'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() => patch(breakMediaLink(selected))}
          >
            {t('slide.mediaBreakLink', { defaultValue: 'Break link / remove source' })}
          </Button>
        </>
      )}
      <p className="text-xs text-muted-foreground">
        {t('slide.mediaInventory', { defaultValue: 'Media in deck' })}: {inventory.items.length} ·{' '}
        {Math.round(inventory.totalEmbeddedBytes / 1024)} KB · {inventory.linkedCount} linked
      </p>
      {inventory.items.map((i) => (
        <p key={i.shapeId} className="text-xs text-muted-foreground">
          #{i.slideIndex + 1} {i.name} ({i.mediaKind}, {Math.round(i.bytes / 1024)} KB)
          {i.hasCaptions ? ' · CC' : ''}
        </p>
      ))}
    </section>
  );
}
