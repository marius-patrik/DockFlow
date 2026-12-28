import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import {
  makeSlideShape,
  type Slide,
  type SlideDeck,
  type SlideRecordSettings,
} from '@/lib/slide-model';
import {
  addRecordStroke,
  captionsFromTranscript,
  clearNarration,
  clearRecordInk,
  clearRecordTiming,
  editCaption,
  exportVideoPlan,
  normalizeRecordSettings,
  type RecordSession,
  recordSessionStep,
  recordSummary,
  setCaptions,
  setNarration,
  teleprompterLines,
} from '@/lib/slide-record';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'rounded-md border px-2 py-1 text-left text-sm hover:bg-accent disabled:opacity-50';

export interface SlideRecordSectionProps {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  onReplaceDeck: (deck: SlideDeck) => void;
  onSlide: (patch: Partial<Slide>) => void;
}

/**
 * Pair each item with a content-derived React key, disambiguating
 * exact duplicates by occurrence. Keeps keys stable across renders
 * for the same list contents without using the array index as key.
 */
function keyedByOccurrence<T>(items: readonly T[], keyOf: (item: T) => string) {
  const seen = new Map<string, number>();
  return items.map((item, index) => {
    const base = keyOf(item);
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return { item, index, key: occurrence === 0 ? base : `${base}#${occurrence}` };
  });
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
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => set({ [key]: e.target.checked } as Partial<SlideRecordSettings>)}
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
        .map((r) => r[0].transcript)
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
        <button
          type="button"
          className={buttonClass}
          disabled={session.state !== 'idle'}
          onClick={() => startRecording(true)}
        >
          {t('slide.recordFromBeginning', { defaultValue: 'Record from beginning' })}
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={session.state !== 'idle'}
          onClick={() => startRecording(false)}
        >
          {t('slide.recordFromCurrent', { defaultValue: 'Record from current slide' })}
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={session.state === 'idle'}
          onClick={pauseResume}
        >
          {session.state === 'paused'
            ? t('slide.recordResume', { defaultValue: 'Resume' })
            : t('slide.recordPause', { defaultValue: 'Pause' })}
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={session.state === 'idle'}
          onClick={advance}
        >
          {t('slide.recordAdvance', { defaultValue: 'Next slide while recording' })}
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={session.state === 'idle'}
          onClick={stopRecording}
        >
          {t('slide.recordStop', { defaultValue: 'Stop recording' })}
        </button>
        <button type="button" className={buttonClass} onClick={screenRecord}>
          {t('slide.screenRecording', { defaultValue: 'Screen recording' })}
        </button>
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
        // biome-ignore lint/a11y/useMediaCaption: live camera preview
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
                ? lines.map((line, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: note lines are positional, text may repeat
                    <p key={i}>{line}</p>
                ? keyedByOccurrence(lines, (line) => line).map(({ item: line, key }) => (
                    <p key={key}>{line}</p>
                  ))
                : slide.notes}
            </div>
          </section>
          <div className="grid grid-cols-2 gap-1">
            <NumericInput
              aria-label="Teleprompter speed"
              value={s.teleprompterSpeed}
              min={0.25}
              max={4}
              step={0.25}
              onChange={(v) => set({ teleprompterSpeed: v })}
            />
            <NumericInput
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
        <button
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(clearNarration(deck, index))}
        >
          {t('slide.clearNarration', { defaultValue: 'Clear narration on slide' })}
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(clearNarration(deck))}
        >
          {t('slide.clearAllNarration', { defaultValue: 'Clear narration on all slides' })}
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(clearRecordTiming(deck, index))}
        >
          {t('slide.clearTiming', { defaultValue: 'Clear timing on slide' })}
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(clearRecordTiming(deck))}
        >
          {t('slide.clearTimings', { defaultValue: 'Clear timings on all slides' })}
        </button>
      </div>
      {slide.recording.narrationDataUrl && (
        <>
          {/* biome-ignore lint/a11y/useMediaCaption: recorded narration playback */}
          <audio controls src={slide.recording.narrationDataUrl} className="w-full" />
          <button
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
          </button>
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
      <button
        type="button"
        className={buttonClass}
        onClick={() => props.onReplaceDeck(clearRecordInk(deck, index))}
      >
        {t('slide.clearRecordInk', { defaultValue: 'Clear recorded ink' })} (
        {slide.recording.strokes.length})
      </button>
      <h4 className="text-sm font-medium">
        {t('slide.recordCaptions', { defaultValue: 'Captions from narration' })}
      </h4>
      <textarea
        className={inputClass}
        rows={3}
        value={transcript}
        placeholder={t('slide.transcript', { defaultValue: 'Transcript' })}
        onChange={(e) => setTranscript(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-1">
        <button type="button" className={buttonClass} onClick={dictate}>
          {t('slide.dictate', { defaultValue: 'Dictate transcript' })}
        </button>
        <button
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
        </button>
      </div>
      {slide.recording.captions.map((cue, i) => (
        <input
          // biome-ignore lint/suspicious/noArrayIndexKey: cues are edited by position, timings may repeat
          key={i}
          className={inputClass}
          aria-label={`Caption ${i + 1}`}
          value={cue.text}
          onChange={(e) => props.onReplaceDeck(editCaption(deck, index, i, e.target.value))}
        />
      ))}
      {keyedByOccurrence(slide.recording.captions, (cue) => `${cue.startMs}-${cue.endMs}`).map(
        ({ item: cue, index: i, key }) => (
          <input
            key={key}
            className={inputClass}
            aria-label={`Caption ${i + 1}`}
            value={cue.text}
            onChange={(e) => props.onReplaceDeck(editCaption(deck, index, i, e.target.value))}
          />
        ),
      )}
      <h4 className="text-sm font-medium">
        {t('slide.exportVideo', { defaultValue: 'Export to video' })}
      </h4>
      <div className="grid grid-cols-2 gap-1">
        <select
          className={inputClass}
          aria-label="Quality"
          value={s.quality}
          onChange={(e) => set({ quality: e.target.value as SlideRecordSettings['quality'] })}
        >
          {['1080p', '720p', '480p'].map((q) => (
            <option key={q} value={q}>
              {q}
            </option>
          ))}
        </select>
        <select
          className={inputClass}
          aria-label="Format"
          value={s.format}
          onChange={(e) => set({ format: e.target.value as SlideRecordSettings['format'] })}
        >
          {['mp4', 'wmv', 'webm'].map((f) => (
            <option key={f} value={f}>
              {f.toUpperCase()}
            </option>
          ))}
        </select>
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
        <input
          type="checkbox"
          checked={slide.recording.cameo}
          onChange={(e) =>
            props.onReplaceDeck({
              ...deck,
              slides: deck.slides.map((sl, i) =>
                i === index
                  ? { ...sl, recording: { ...sl.recording, cameo: e.target.checked } }
                  : sl,
              ),
            })
          }
        />
        {t('slide.cameoSlide', { defaultValue: 'Cameo on this slide' })}
      </label>
      <NumericInput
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
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              exportCancelRef.current = true;
            }}
          >
            {t('slide.cancelExport', { defaultValue: 'Cancel export' })} ({exportProgress}%)
          </button>
        </>
      ) : (
        <button type="button" className={buttonClass} onClick={exportVideo}>
          {t('slide.exportVideo', { defaultValue: 'Export to video' })}
        </button>
      )}
      <input
        className={inputClass}
        value={s.publishTarget}
        placeholder={t('slide.publishTarget', {
          defaultValue: 'Publish target (Stream / SharePoint / OneDrive)',
        })}
        onChange={(e) => set({ publishTarget: e.target.value })}
      />
    </section>
  );
}
