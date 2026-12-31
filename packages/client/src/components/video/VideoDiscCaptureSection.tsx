import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Camera, Circle, Disc3, MonitorUp, Play, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { useTRPC } from '@/lib/trpc';

/**
 * Video slice 6 disc + capture section: inspect a disc folder / ISO /
 * CUE image server-side and play extracted titles; browser camera /
 * screen / microphone capture with preview + level meter, recorded
 * locally as input and uploaded to the server for storage; server
 * capture devices listed with honest status.
 */
export function VideoDiscCaptureSection({ onPlayPath }: { onPlayPath: (path: string) => void }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [discPath, setDiscPath] = useState('');
  const [discSubmitted, setDiscSubmitted] = useState(false);
  const inspect = useMutation(
    trpc.video.discInspect.mutationOptions({
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const extract = useMutation(
    trpc.video.discExtractTitle.mutationOptions({
      onSuccess: (result) => onPlayPath(result.outputPath),
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const lookup = useMutation(
    trpc.video.audioCdLookup.mutationOptions({
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const devices = useQuery(trpc.video.captureDevices.queryOptions());
  const drives = useQuery(trpc.video.discDrives.queryOptions());
  const upload = useMutation(
    trpc.video.captureUpload.mutationOptions({
      onSuccess: (result) => {
        toast.add({ title: `Recording saved to ${result.outputPath}` });
        onPlayPath(result.outputPath);
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );

  const [captureKind, setCaptureKind] = useState<'camera' | 'screen' | 'microphone' | null>(null);
  const [recording, setRecording] = useState(false);
  const [level, setLevel] = useState(0);
  const previewRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<{ ctx: AudioContext; raf: number } | null>(null);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => {
      track.stop();
    });
    streamRef.current = null;
    if (audioRef.current) {
      cancelAnimationFrame(audioRef.current.raf);
      fireAndForget('close disc capture audio context', audioRef.current.ctx.close());
      audioRef.current = null;
    }
    setLevel(0);
    setCaptureKind(null);
  };
  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => {
        track.stop();
      });
      if (audioRef.current) {
        cancelAnimationFrame(audioRef.current.raf);
        fireAndForget('close disc capture audio context', audioRef.current.ctx.close());
      }
    },
    [],
  );
  useEffect(() => {
    if (captureKind && previewRef.current && streamRef.current)
      previewRef.current.srcObject = streamRef.current;
  }, [captureKind]);

  const startPreview = async (kind: 'camera' | 'screen' | 'microphone') => {
    try {
      stopStream();
      const stream =
        kind === 'screen'
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
          : await navigator.mediaDevices.getUserMedia(
              kind === 'camera' ? { video: true, audio: true } : { audio: true },
            );
      streamRef.current = stream;
      setCaptureKind(kind);
      if (previewRef.current) previewRef.current.srcObject = stream;
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length > 0) {
        const ctx = new AudioContext();
        const analyser = ctx.createAnalyser();
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          const peak = data.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0) / 128;
          setLevel(Math.min(1, peak));
          if (audioRef.current) audioRef.current.raf = requestAnimationFrame(tick);
        };
        audioRef.current = { ctx, raf: requestAnimationFrame(tick) };
      }
    } catch (error) {
      toast.add({
        title: `Capture permission/device unavailable: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  };

  const toggleRecord = () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!streamRef.current || !captureKind) return;
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    chunksRef.current = [];
    recorder.ondataavailable = (event) => chunksRef.current.push(event.data);
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      fireAndForget(
        'upload captured disc media',
        blob.arrayBuffer().then((buffer) => {
          let binary = '';
          const bytes = new Uint8Array(buffer);
          for (let i = 0; i < bytes.length; i += 0x8000)
            binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          upload.mutate({ kind: captureKind, mimeType, dataBase64: btoa(binary) });
        }),
      );
    };
    recorderRef.current = recorder;
    recorder.start(1000);
    setRecording(true);
  };

  const discErrors = discSubmitted
    ? validateRequiredText(
        [{ fieldId: 'video-disc-path', label: 'Disc path', value: discPath }],
        t('formFieldRequired'),
      )
    : [];
  const submitInspect = () => {
    setDiscSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'video-disc-path', label: 'Disc path', value: discPath }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    inspect.mutate({ path: discPath.trim() });
  };

  const [angles, setAngles] = useState<Record<string, number>>({});
  const disc = inspect.data;
  return (
    <section>
      <h3 className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Disc3 className="size-4" /> Disc &amp; capture
      </h3>
      <FormErrorSummary errors={discErrors} />
      <div className="flex items-end gap-1">
        <label className="grid flex-1 gap-0.5" htmlFor="video-disc-path">
          <span className="text-xs text-muted-foreground">
            Disc path
            <RequiredMark />
          </span>
          <Input
            id="video-disc-path"
            value={discPath}
            onChange={(event) => setDiscPath(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && submitInspect()}
            placeholder="Disc folder, .iso or .cue path"
            aria-required
            aria-invalid={discErrors[0] ? true : undefined}
            aria-describedby={discErrors[0] ? 'video-disc-path-error' : undefined}
          />
          {discErrors[0] ? (
            <span id="video-disc-path-error" className="text-xs text-destructive">
              {discErrors[0].message}
            </span>
          ) : null}
        </label>
        <Button size="sm" disabled={inspect.isPending} onClick={submitInspect}>
          Inspect
        </Button>
      </div>
      {drives.data && drives.data.drives.length === 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">{drives.data.status}</p>
      ) : null}
      {disc ? (
        <div className="mt-2 flex flex-col gap-1">
          <p className="text-sm">
            {disc.label || disc.kind} · {disc.kind} · {disc.titles.length} titles
          </p>
          <p className="text-xs text-muted-foreground">{disc.encryption.detail}</p>
          <p className="text-xs text-muted-foreground">{disc.menus.status}</p>
          <p className="text-xs text-muted-foreground">{disc.region}</p>
          {disc.titles.map((title) => (
            <div key={title.id} className="flex flex-col gap-0.5">
              <div className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate text-sm">
                  {title.label}
                  {title.mainFeature ? ' · main feature' : ''}
                  {title.sizeBytes > 0 ? ` · ${(title.sizeBytes / 1e6).toFixed(0)} MB` : ''}
                  {title.chapters && title.chapters.length > 0
                    ? ` · ${title.chapters.length} chapters`
                    : ''}
                </span>
                {title.playable && (title.angleCount ?? 1) > 1 ? (
                  <label className="flex items-center gap-1 text-xs text-muted-foreground">
                    Angle
                    <ChoiceSelect
                      aria-label={`Angle for ${title.label}`}
                      className="rounded border bg-background px-1 py-0.5 text-xs"
                      value={angles[title.id] ?? 1}
                      onValueChange={(event) =>
                        setAngles((prev) => ({ ...prev, [title.id]: Number(event) }))
                      }
                    >
                      {Array.from({ length: title.angleCount ?? 1 }, (_, i) => i + 1).map(
                        (angle) => (
                          <option key={angle} value={angle}>
                            {angle}
                          </option>
                        ),
                      )}
                    </ChoiceSelect>
                  </label>
                ) : null}
                {title.playable ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={extract.isPending}
                    onClick={() =>
                      extract.mutate({
                        path: discPath.trim(),
                        titleId: title.id,
                        angle: angles[title.id] ?? 1,
                      })
                    }
                  >
                    <Play /> Play
                  </Button>
                ) : null}
              </div>
              {title.detail ? (
                <p className="truncate text-xs text-muted-foreground">{title.detail}</p>
              ) : null}
              {title.chapters && title.chapters.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  {title.chapters
                    .map(
                      (chapter) =>
                        `${chapter.index}. ${Math.floor(chapter.startSec / 60)}:${String(Math.floor(chapter.startSec % 60)).padStart(2, '0')}`,
                    )
                    .join(' · ')}
                </p>
              ) : null}
            </div>
          ))}
          {disc.kind === 'audiocd' && disc.source === 'cue' ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => lookup.mutate({ path: discPath.trim() })}
            >
              freedb lookup
            </Button>
          ) : null}
          {lookup.data ? (
            <p className="text-xs text-muted-foreground">
              {lookup.data.discId}: {lookup.data.matches.join('; ') || lookup.data.status}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => void startPreview('camera')}>
          <Camera /> Camera
        </Button>
        <Button size="sm" variant="outline" onClick={() => void startPreview('screen')}>
          <MonitorUp /> Screen
        </Button>
        <Button size="sm" variant="outline" onClick={() => void startPreview('microphone')}>
          Microphone
        </Button>
        {captureKind ? (
          <>
            <Button size="sm" onClick={toggleRecord} disabled={upload.isPending}>
              {recording ? <Square /> : <Circle />} {recording ? 'Stop & save' : 'Record'}
            </Button>
            <Button size="sm" variant="outline" onClick={stopStream}>
              Close preview
            </Button>
          </>
        ) : null}
      </div>
      {captureKind ? (
        <div className="mt-2">
          {captureKind !== 'microphone' ? (
            <video ref={previewRef} autoPlay muted playsInline className="w-full rounded" />
          ) : null}
          <meter
            className="mt-1 h-2 w-full"
            aria-label="Microphone level"
            min={0}
            max={100}
            value={Math.round(level * 100)}
          />
        </div>
      ) : null}
      {devices.data ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Server capture ({devices.data.platform}):{' '}
          {devices.data.cameras.length > 0 ? devices.data.cameras.join(', ') : devices.data.status}
        </p>
      ) : null}
    </section>
  );
}
