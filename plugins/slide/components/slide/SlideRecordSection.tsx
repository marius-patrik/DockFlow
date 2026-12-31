import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { addRecordStroke } from '@dockflow/plugin-slide/functions/add-record-stroke';
import { captionsFromTranscript } from '@dockflow/plugin-slide/functions/captions-from-transcript';
import { captionsToWebVtt } from '@dockflow/plugin-slide/functions/captions-to-web-vtt';
import { clearNarration } from '@dockflow/plugin-slide/functions/clear-narration';
import { clearRecordInk } from '@dockflow/plugin-slide/functions/clear-record-ink';
import { clearRecordTiming } from '@dockflow/plugin-slide/functions/clear-record-timing';
import { editCaption } from '@dockflow/plugin-slide/functions/edit-caption';
import { exportVideoPlan } from '@dockflow/plugin-slide/functions/export-video-plan';
import { normalizeRecordSettings } from '@dockflow/plugin-slide/functions/normalize-record-settings';
import { recordSessionStep } from '@dockflow/plugin-slide/functions/record-session-step';
import { recordSummary } from '@dockflow/plugin-slide/functions/record-summary';
import { setCaptions } from '@dockflow/plugin-slide/functions/set-captions';
import { setNarration } from '@dockflow/plugin-slide/functions/set-narration';
import { teleprompterLines } from '@dockflow/plugin-slide/functions/teleprompter-lines';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  makeSlideShape,
  type Slide,
  type SlideDeck,
  type SlideRecordSettings,
} from '../../functions/slide-model';
import type { RecordSession } from '../../functions/slide-record';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
/**
 * Stable React keys for editable rows whose model items carry no id and
 * are edited by position (a content key would remount the focused input
 * mid-edit). Ids belong to row slots of one owner list: they survive
 * value edits and appends, and regenerate when the owner changes.
 */
function usePositionalRowIds(ownerId: string | null, count: number): string[] {
  const [state, setState] = useState<{ ownerId: string | null; ids: string[] }>({
    ownerId,
    ids: [],
  });
  if (state.ownerId !== ownerId || state.ids.length !== count) {
    const ids = state.ownerId === ownerId ? state.ids.slice(0, count) : [];
    while (ids.length < count) ids.push(crypto.randomUUID());
    setState({ ownerId, ids });
    return ids;
  }
  return state.ids;
}

const buttonClass =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-start text-sm hover:bg-accent disabled:opacity-50';

export interface SlideRecordSectionProps {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  onReplaceDeck: (deck: SlideDeck) => void;
  onSlide: (patch: Partial<Slide>) => void;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

/** Record (slice 19, §9): studio, narration, ink, captions, export. */
export function SlideRecordSection(props: SlideRecordSectionProps) {
  const { t } = useTranslation();
  const { deck } = props;
  const s = normalizeRecordSettings(deck.recordSettings);
  const [index, setIndex] = useState(props.slideIndex);
  const slide = deck.slides[Math.min(index, deck.slides.length - 1)] ?? props.slide;
  const captionIds = usePositionalRowIds(slide.id, slide.recording.captions.length);
  const [session, setSession] = useState<RecordSession>({
    state: 'idle',
    slideIndex: props.slideIndex,
    elapsedMs: 0,
  });
  const [error, setError] = useState('');
  const [transcript, setTranscript] = useState('');
  const [exportProgress, setExportProgress] = useState(-1);
  const [promptScroll, setPromptScroll] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedRef = useRef(0);
  const pausedTotalRef = useRef(0);
  const pausedAtRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const deckRef = useRef(deck);
  deckRef.current = deck;
  const exportCancelRef = useRef(false);
  const strokeRef = useRef<{ x: number; y: number; tMs: number }[]>([]);

  const set = (patch: Partial<SlideRecordSettings>) =>
    props.onReplaceDeck({
      ...deck,
      recordSettings: normalizeRecordSettings({ ...s, ...patch }),
    });
  const check = (label: string, value: boolean, key: keyof SlideRecordSettings) => (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox
        checked={value}
        onCheckedChange={(e) => set({ [key]: e } as Partial<SlideRecordSettings>)}
      />
      {label}
    </label>
  );

  useEffect(() => {
    if (!s.teleprompter || session.state !== 'recording') return;
    const timer = setInterval(() => setPromptScroll((v) => v + s.teleprompterSpeed), 50);
    return () => clearInterval(timer);
  }, [s.teleprompter, s.teleprompterSpeed, session.state]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => {
        track.stop();
      });
    },
    [],
  );

  async function openStream(): Promise<MediaStream> {
    if (streamRef.current?.active) return streamRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: s.microphone,
      video: s.camera,
    });
    streamRef.current = stream;
    if (videoRef.current) videoRef.current.srcObject = stream;
    return stream;
  }

  function startSegment(atIndex: number) {
    const stream = streamRef.current;
    if (!stream) return;
    chunksRef.current = [];
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunksRef.current.push(e.data);
    };
    recorder.onstop = async () => {
      const durationMs = Date.now() - startedRef.current - pausedTotalRef.current;
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
      if (blob.size && durationMs > 200) {
        const dataUrl = await blobToDataUrl(blob);
        props.onReplaceDeck(
          setNarration(deckRef.current, atIndex, {
            dataUrl,
            mime: recorder.mimeType,
            durationMs,
          }),
        );
      }
    };
    recorderRef.current = recorder;
    startedRef.current = Date.now();
    pausedTotalRef.current = 0;
    recorder.start(250);
  }

  async function startRecording(fromBeginning: boolean) {
    setError('');
    try {
      await openStream();
    } catch {
      setError(
        t('slide.recordNoDevice', {
          defaultValue: 'Camera/microphone unavailable or permission denied',
        }),
      );
      return;
    }
    const start = fromBeginning ? 0 : props.slideIndex;
    setIndex(start);
    setPromptScroll(0);
    setSession(recordSessionStep(session, 'start', deck.slides.length, start));
    startSegment(start);
  }

  function pauseResume() {
    const recorder = recorderRef.current;
    if (!recorder) return;
    if (session.state === 'recording') {
      recorder.pause();
      pausedAtRef.current = Date.now();
      setSession(recordSessionStep(session, 'pause', deck.slides.length));
    } else if (session.state === 'paused') {
      recorder.resume();
      pausedTotalRef.current += Date.now() - pausedAtRef.current;
      setSession(recordSessionStep(session, 'resume', deck.slides.length));
    }
  }

  function advance() {
    const next = recordSessionStep(session, 'advance', deck.slides.length);
    recorderRef.current?.stop();
    setIndex(next.slideIndex);
    setPromptScroll(0);
    setSession({ ...next, state: 'recording' });
    // Let the stopped segment save before the next segment starts.
    setTimeout(() => startSegment(next.slideIndex), 350);
  }

  function stopRecording() {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setSession(recordSessionStep(session, 'stop', deck.slides.length));
  }

  async function screenRecord() {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        download(new Blob(chunks, { type: recorder.mimeType }), 'screen-recording.webm');
      };
      recorder.start();
      stream.getVideoTracks()[0]?.addEventListener('ended', () => recorder.stop());
    } catch {
      setError(
        t('slide.recordNoDevice', {
          defaultValue: 'Camera/microphone unavailable or permission denied',
        }),
      );
    }
  }

  function dictate() {
    const Ctor =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    if (!Ctor) {
      setError(
        t('slide.recordNoSpeech', {
          defaultValue:
            'Speech recognition is not available in this browser — type or paste the transcript',
        }),
      );
      return;
    }
    const recognition = new (
      Ctor as new () => {
        lang: string;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        start: () => void;
      }
    )();
    recognition.lang = deck.showSettings.captionLanguage;
    recognition.continuous = true;
    recognition.onresult = (e) => {
      const text = Array.from(e.results)
        .map((r) => r[0]?.transcript ?? '')
        .join(' ');
      setTranscript(text);
    };
    recognition.start();
  }

  async function exportVideo() {
    const plan = exportVideoPlan(deck);
    const canvas = document.createElement('canvas');
    canvas.width = plan.width;
    canvas.height = plan.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    exportCancelRef.current = false;
    setExportProgress(0);
    const audioCtx = new AudioContext();
    const audioDest = audioCtx.createMediaStreamDestination();
    const stream = new MediaStream([
      ...canvas.captureStream(30).getVideoTracks(),
      ...audioDest.stream.getAudioTracks(),
    ]);
    const wanted = [plan.mimeType, 'video/mp4', 'video/webm'].find((m) =>
      MediaRecorder.isTypeSupported(m),
    );
    const recorder = new MediaRecorder(stream, wanted ? { mimeType: wanted } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    recorder.start(250);
    const scaleX = plan.width / deck.widthIn;
    const scaleY = plan.height / deck.heightIn;
    for (const part of plan.slides) {
      if (exportCancelRef.current) break;
      const current = deck.slides[part.slideIndex];
      if (!current) continue;
      const startedAt = performance.now();
      if (s.useRecordedNarrations && current.recording.narrationDataUrl) {
        try {
          const bytes = await (await fetch(current.recording.narrationDataUrl)).arrayBuffer();
          const buffer = await audioCtx.decodeAudioData(bytes);
          const source = audioCtx.createBufferSource();
          source.buffer = buffer;
          source.connect(audioDest);
          source.start();
        } catch {
          // Narration that fails to decode exports silently for that slide.
        }
      }
      while (performance.now() - startedAt < part.durationMs && !exportCancelRef.current) {
        const elapsed = performance.now() - startedAt;
        ctx.fillStyle = current.background || '#ffffff';
        ctx.fillRect(0, 0, plan.width, plan.height);
        for (const shape of current.shapes) {
          if (shape.fill && shape.fill !== 'transparent') {
            ctx.fillStyle = shape.fill;
            ctx.fillRect(shape.x * scaleX, shape.y * scaleY, shape.w * scaleX, shape.h * scaleY);
          }
          if (shape.text) {
            ctx.fillStyle = shape.color || '#111111';
            ctx.font = `${shape.bold ? 'bold ' : ''}${Math.round((shape.fontSize * scaleY) / 72)}px sans-serif`;
            ctx.textBaseline = 'top';
            shape.text.split('\n').forEach((line, li) => {
              ctx.fillText(
                line,
                shape.x * scaleX,
                (shape.y + li * (shape.fontSize / 60)) * scaleY,
                shape.w * scaleX,
              );
            });
          }
        }
        for (const stroke of current.recording.strokes) {
          ctx.strokeStyle = stroke.color;
          ctx.lineWidth = stroke.tool === 'highlighter' ? 10 : 4;
          ctx.beginPath();
          stroke.points
            .filter((p) => p.tMs <= elapsed)
            .forEach((p, pi) => {
              const x = p.x * plan.width;
              const y = p.y * plan.height;
              if (pi === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            });
          ctx.stroke();
        }
        if (plan.cameo.enabled && videoRef.current?.srcObject) {
          ctx.drawImage(videoRef.current, plan.cameo.x, plan.cameo.y, plan.cameo.w, plan.cameo.h);
        }
        const cue = current.recording.captions.find(
          (c) => elapsed >= c.startMs && elapsed <= c.endMs,
        );
        if (cue) {
          ctx.font = `${Math.round(plan.height * 0.035)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(0,0,0,0.7)';
          const w = ctx.measureText(cue.text).width + 24;
          ctx.fillRect((plan.width - w) / 2, plan.height * 0.9, w, plan.height * 0.055);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(cue.text, plan.width / 2, plan.height * 0.905);
          ctx.textAlign = 'left';
        }
        setExportProgress(Math.round(((part.startMs + elapsed) / plan.totalMs) * 100));
        await new Promise((r) => setTimeout(r, 33));
      }
    }
    recorder.stop();
    await done;
    await audioCtx.close();
    setExportProgress(-1);
    if (!exportCancelRef.current && chunks.length) {
      const ext = recorder.mimeType.includes('mp4') ? 'mp4' : 'webm';
      download(
        new Blob(chunks, { type: recorder.mimeType }),
        `${deck.title.replace(/[^\w -]+/g, '').trim() || 'presentation'}.${ext}`,
      );
    }
  }

  const plan = exportVideoPlan(deck);
  const lines = teleprompterLines(slide.notes);

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.record', { defaultValue: 'Record' })}</h3>
      <p className="text-xs text-muted-foreground">{recordSummary(deck)}</p>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="grid grid-cols-2 gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={session.state !== 'idle'}
          onClick={() => startRecording(true)}
        >
          {t('slide.recordFromBeginning', { defaultValue: 'Record from beginning' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={session.state !== 'idle'}
          onClick={() => startRecording(false)}
        >
          {t('slide.recordFromCurrent', { defaultValue: 'Record from current slide' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={session.state === 'idle'}
          onClick={pauseResume}
        >
          {session.state === 'paused'
            ? t('slide.recordResume', { defaultValue: 'Resume' })
            : t('slide.recordPause', { defaultValue: 'Pause' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={session.state === 'idle'}
          onClick={advance}
        >
          {t('slide.recordAdvance', { defaultValue: 'Next slide while recording' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={session.state === 'idle'}
          onClick={stopRecording}
        >
          {t('slide.recordStop', { defaultValue: 'Stop recording' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={screenRecord}
        >
          {t('slide.screenRecording', { defaultValue: 'Screen recording' })}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t('slide.recordSlide', { defaultValue: 'Recording slide' })} {index + 1}/
        {deck.slides.length}
        {slide.recording.narrationDataUrl
          ? ` · ${Math.round(slide.recording.narrationDurationMs / 100) / 10}s`
          : ''}
      </p>
      {check(t('slide.recordCamera', { defaultValue: 'Camera (cameo)' }), s.camera, 'camera')}
      {check(
        t('slide.recordMicrophone', { defaultValue: 'Microphone' }),
        s.microphone,
        'microphone',
      )}
      {s.camera && (
        <video ref={videoRef} autoPlay muted playsInline className="w-full rounded-md border" />
      )}
      {check(
        t('slide.teleprompter', { defaultValue: 'Teleprompter (speaker notes)' }),
        s.teleprompter,
        'teleprompter',
      )}
      {s.teleprompter && (
        <>
          <section
            className="max-h-28 overflow-hidden rounded-md border p-2"
            aria-label="Teleprompter"
          >
            <div
              style={{
                transform: `translateY(${-promptScroll}px)`,
                fontSize: s.teleprompterFontSize,
                lineHeight: 1.4,
              }}
            >
              {lines.length
                ? withContentKeys(lines, (line) => line).map(({ key, item: line }) => (
                    <p key={key}>{line}</p>
                  ))
                : slide.notes}
            </div>
          </section>
          <div className="grid grid-cols-2 gap-1">
            <NumericInput
              id="slide-record-teleprompter-speed"
              aria-label="Teleprompter speed"
              value={s.teleprompterSpeed}
              min={0.25}
              max={4}
              step={0.25}
              onChange={(v) => set({ teleprompterSpeed: v })}
            />
            <NumericInput
              id="slide-record-teleprompter-font-size"
              aria-label="Teleprompter font size"
              value={s.teleprompterFontSize}
              min={12}
              max={72}
              step={2}
              onChange={(v) => set({ teleprompterFontSize: v })}
            />
          </div>
        </>
      )}
      {!s.teleprompter && slide.notes && (
        <p className="max-h-20 overflow-y-auto rounded-md border p-2 text-xs">{slide.notes}</p>
      )}
      <div className="grid grid-cols-2 gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(clearNarration(deck, index))}
        >
          {t('slide.clearNarration', { defaultValue: 'Clear narration on slide' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(clearNarration(deck))}
        >
          {t('slide.clearAllNarration', { defaultValue: 'Clear narration on all slides' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(clearRecordTiming(deck, index))}
        >
          {t('slide.clearTiming', { defaultValue: 'Clear timing on slide' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(clearRecordTiming(deck))}
        >
          {t('slide.clearTimings', { defaultValue: 'Clear timings on all slides' })}
        </Button>
      </div>
      {slide.recording.narrationDataUrl && (
        <>
          <audio controls src={slide.recording.narrationDataUrl} className="w-full">
            <track
              kind="captions"
              label={t('slide.recordCaptions', { defaultValue: 'Captions from narration' })}
              src={`data:text/vtt;charset=utf-8,${encodeURIComponent(
                captionsToWebVtt(slide.recording.captions),
              )}`}
              default={slide.recording.captions.length > 0}
            />
          </audio>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() =>
              props.onSlide({
                shapes: [
                  ...slide.shapes,
                  makeSlideShape({
                    kind: 'audio',
                    name: 'Recorded narration',
                    x: 0.7,
                    y: deck.heightIn - 1,
                    w: 2,
                    h: 0.6,
                    mediaSource: slide.recording.narrationDataUrl,
                    mediaKind: 'recorded',
                    mediaMime: slide.recording.narrationMime,
                    mediaDurationSec: slide.recording.narrationDurationMs / 1000,
                  }),
                ],
              })
            }
          >
            {t('slide.insertRecordedAudio', { defaultValue: 'Insert recording as audio' })}
          </Button>
        </>
      )}
      <h4 className="text-sm font-medium">
        {t('slide.recordInk', { defaultValue: 'Ink / laser while recording' })}
      </h4>
      <canvas
        className="h-24 w-full touch-none rounded-md border"
        aria-label="Ink pad"
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          strokeRef.current = [
            {
              x: (e.clientX - rect.left) / rect.width,
              y: (e.clientY - rect.top) / rect.height,
              tMs: 0,
            },
          ];
        }}
        onPointerMove={(e) => {
          if (!strokeRef.current.length || e.buttons !== 1) return;
          const rect = e.currentTarget.getBoundingClientRect();
          strokeRef.current.push({
            x: (e.clientX - rect.left) / rect.width,
            y: (e.clientY - rect.top) / rect.height,
            tMs:
              session.state === 'recording'
                ? Date.now() - startedRef.current
                : strokeRef.current.length * 16,
          });
        }}
        onPointerUp={() => {
          if (strokeRef.current.length > 1)
            props.onReplaceDeck(
              addRecordStroke(deck, index, {
                tool: 'pen',
                color: '#e81123',
                points: strokeRef.current,
              }),
            );
          strokeRef.current = [];
        }}
      />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={buttonClass}
        onClick={() => props.onReplaceDeck(clearRecordInk(deck, index))}
      >
        {t('slide.clearRecordInk', { defaultValue: 'Clear recorded ink' })} (
        {slide.recording.strokes.length})
      </Button>
      <h4 className="text-sm font-medium">
        {t('slide.recordCaptions', { defaultValue: 'Captions from narration' })}
      </h4>
      <Textarea
        className={inputClass}
        rows={3}
        value={transcript}
        placeholder={t('slide.transcript', { defaultValue: 'Transcript' })}
        aria-label={t('slide.transcript', { defaultValue: 'Transcript' })}
        onChange={(e) => setTranscript(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-1">
        <Button variant="outline" size="sm" type="button" className={buttonClass} onClick={dictate}>
          {t('slide.dictate', { defaultValue: 'Dictate transcript' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() =>
            props.onReplaceDeck(
              setCaptions(
                deck,
                index,
                captionsFromTranscript(transcript, slide.recording.narrationDurationMs),
              ),
            )
          }
        >
          {t('slide.generateCaptions', { defaultValue: 'Generate captions' })}
        </Button>
      </div>
      {slide.recording.captions.map((cue, i) => (
        <Input
          key={captionIds[i]}
          className={inputClass}
          aria-label={`Caption ${i + 1}`}
          value={cue.text}
          onChange={(e) => props.onReplaceDeck(editCaption(deck, index, i, e.target.value))}
        />
      ))}
      <h4 className="text-sm font-medium">
        {t('slide.exportVideo', { defaultValue: 'Export to video' })}
      </h4>
      <div className="grid grid-cols-2 gap-1">
        <ChoiceSelect
          className={inputClass}
          aria-label="Quality"
          value={s.quality}
          onValueChange={(e) => set({ quality: e as SlideRecordSettings['quality'] })}
        >
          {['1080p', '720p', '480p'].map((q) => (
            <option key={q} value={q}>
              {q}
            </option>
          ))}
        </ChoiceSelect>
        <ChoiceSelect
          className={inputClass}
          aria-label="Format"
          value={s.format}
          onValueChange={(e) => set({ format: e as SlideRecordSettings['format'] })}
        >
          {['mp4', 'wmv', 'webm'].map((f) => (
            <option key={f} value={f}>
              {f.toUpperCase()}
            </option>
          ))}
        </ChoiceSelect>
      </div>
      {check(
        t('slide.useRecordedTimings', { defaultValue: 'Use recorded timings' }),
        s.useRecordedTimings,
        'useRecordedTimings',
      )}
      {check(
        t('slide.useRecordedNarrations', { defaultValue: 'Use recorded narrations' }),
        s.useRecordedNarrations,
        'useRecordedNarrations',
      )}
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={slide.recording.cameo}
          onCheckedChange={(e) =>
            props.onReplaceDeck({
              ...deck,
              slides: deck.slides.map((sl, i) =>
                i === index ? { ...sl, recording: { ...sl.recording, cameo: e } } : sl,
              ),
            })
          }
        />
        {t('slide.cameoSlide', { defaultValue: 'Cameo on this slide' })}
      </label>
      <NumericInput
        id="slide-record-seconds-per-slide"
        aria-label="Seconds per slide"
        value={s.secondsPerSlide}
        min={1}
        max={600}
        step={1}
        onChange={(v) => set({ secondsPerSlide: v })}
      />
      <p className="text-xs text-muted-foreground">
        {plan.width}×{plan.height} · {Math.round(plan.totalMs / 1000)}s
      </p>
      {exportProgress >= 0 ? (
        <>
          <progress className="w-full" value={exportProgress} max={100} />
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() => {
              exportCancelRef.current = true;
            }}
          >
            {t('slide.cancelExport', { defaultValue: 'Cancel export' })} ({exportProgress}%)
          </Button>
        </>
      ) : (
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={exportVideo}
        >
          {t('slide.exportVideo', { defaultValue: 'Export to video' })}
        </Button>
      )}
      <Input
        className={inputClass}
        value={s.publishTarget}
        placeholder={t('slide.publishTarget', {
          defaultValue: 'Publish target (Stream / SharePoint / OneDrive)',
        })}
        aria-label={t('slide.publishTarget', {
          defaultValue: 'Publish target (Stream / SharePoint / OneDrive)',
        })}
        onChange={(e) => set({ publishTarget: e.target.value })}
      />
    </section>
  );
}
