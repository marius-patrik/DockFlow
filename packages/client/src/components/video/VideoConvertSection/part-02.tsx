/** Part 2 of 2 — split from ../VideoConvertSection.tsx; entry re-exports all parts. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Circle, Download, History, Radio, RefreshCw, Square, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { buildBackgroundTaskToast } from '@/lib/background-notifications/build-background-task-toast';
import { resolveBackgroundTaskNotifications } from '@/lib/background-notifications/resolve-background-task-notifications';
import { getSettingsValues } from '@/lib/get-settings-values';
import { openPanel } from '@/lib/layout/open-panel';
import { backgroundNotificationSettings } from '@/lib/notification-preferences/background-notification-settings';
import { useTRPC } from '@/lib/trpc';
import { validateCustomProfile } from '@/lib/validate-custom-profile';
import {
  deriveVideoPreferenceEffects,
  videoPreferencesFromSettings,
} from '@/lib/video-preferences';
import { LOGO_POSITIONS, type LogoPosition } from '@/lib/video-recording';
import { useAppStore } from '@/store/app-store';
import { VideoWatchSection } from '../VideoWatchSection';
import { AUDIO_CODECS, CONTAINERS, VIDEO_CODECS } from './part-01';

export function VideoConvertSection({ currentPath }: { currentPath: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [initial] = useState(() =>
    deriveVideoPreferenceEffects(videoPreferencesFromSettings(getSettingsValues())),
  );
  const [profileId, setProfileId] = useState('mp4-h264');
  const [startSec, setStartSec] = useState('');
  const [endSec, setEndSec] = useState('');
  const [pushUrl, setPushUrl] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [useCustom, setUseCustom] = useState(false);
  const [custom, setCustom] = useState({
    // video.streamMuxer seeds the output container (hls = stream-out).
    container: (initial.streamMuxer === 'hls'
      ? 'mp4'
      : initial.streamMuxer) as (typeof CONTAINERS)[number],
    videoCodec: 'libx264' as (typeof VIDEO_CODECS)[number] | null,
    audioCodec: 'aac' as (typeof AUDIO_CODECS)[number] | null,
    crf: '20',
    videoBitrateKbps: '',
    audioBitrateKbps: '192',
    maxHeight: '',
    fps: '',
    preset: 'medium',
    faststart: true,
  });
  const [outputDir, setOutputDir] = useState('video-output');
  const [watermarkText, setWatermarkText] = useState('');
  const [logoPath, setLogoPath] = useState('');
  const [logoPosition, setLogoPosition] = useState<LogoPosition>('bottom-right');
  const [logoOpacity, setLogoOpacity] = useState('0.85');
  const [burnStream, setBurnStream] = useState('');
  const [advanced, setAdvanced] = useState({
    rateControl: '',
    maxrateKbps: '',
    bufsizeKbps: '',
    gopFrames: '',
    bFrames: '',
    tune: '',
    encoderProfile: '',
    encoderLevel: '',
    fragmentedMp4: false,
  });
  const [recordingDir, setRecordingDir] = useState(
    initial.recordingDirectory || 'video-output/recordings',
  );
  const [recordingPattern, setRecordingPattern] = useState(initial.recordingPattern);
  const [timeshiftId, setTimeshiftId] = useState<string | null>(null);
  const [windowMin, setWindowMin] = useState('30');
  const [behindSec, setBehindSec] = useState('');
  const [alsoRecord, setAlsoRecord] = useState(false);
  const [duplicatePush, setDuplicatePush] = useState(false);
  const [sapAnnounce, setSapAnnounce] = useState(initial.sapAnnounce);
  const [ttl, setTtl] = useState(initial.streamTtl > 1 ? String(initial.streamTtl) : '');
  const [lastSoutUrl, setLastSoutUrl] = useState<string | null>(null);

  const profiles = useQuery(trpc.video.convertProfiles.queryOptions());
  const soutCatalogue = useQuery(trpc.video.soutCatalogue.queryOptions());
  const jobs = useQuery(trpc.video.jobs.queryOptions(undefined, { refetchInterval: 2000 }));
  const timeshift = useQuery(
    trpc.video.timeshiftStatus.queryOptions(
      { id: timeshiftId ?? '00000000-0000-4000-8000-000000000000' },
      { enabled: timeshiftId !== null, refetchInterval: 2000 },
    ),
  );
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: [['video', 'jobs']] });
  // Background completion (UX §13): convert/merge jobs finishing while
  // the user is elsewhere toast with a deep link back to Video; the
  // toast manager's category/quiet-hours preferences gate them.
  // Record/stream sessions are user-stopped live work, not background
  // tasks, so they keep their own start/stop feedback only.
  const jobStatusesRef = useRef(new Map<string, string>());
  useEffect(() => {
    const current = (jobs.data ?? [])
      .filter((job) => job.kind === 'convert' || job.kind === 'merge')
      .map((job) => ({
        id: job.id,
        label: job.label,
        status: job.status,
        panelId: 'video',
        detail: job.error ?? job.outputPath ?? undefined,
      }));
    const notifications = resolveBackgroundTaskNotifications({
      previous: jobStatusesRef.current,
      current,
      documentHidden: typeof document !== 'undefined' && document.hidden,
      activePanelId: useAppStore.getState().activePanelId,
      enabled: backgroundNotificationSettings().enabled,
    });
    jobStatusesRef.current = new Map(current.map((job) => [job.id, job.status]));
    for (const notification of notifications) {
      toast.add(
        buildBackgroundTaskToast({
          notification,
          doneTitle: 'Video job finished',
          failedTitle: 'Video job failed',
          openLabel: 'Open video',
          onOpen: () => openPanel('video'),
        }),
      );
    }
  }, [jobs.data]);
  const onError = (error: unknown) =>
    toast.errorCopy({
      what: 'The video job did not start',
      why: error instanceof Error ? error.message : undefined,
      action: 'Check the file and output folder, then try again',
      preserved: 'Your source file is unchanged',
    });
  const convert = useMutation(
    trpc.video.convert.mutationOptions({
      onSuccess: () => {
        toast.success('Conversion queued');
        setDialogOpen(false);
        invalidate();
      },
      onError,
    }),
  );
  const record = useMutation(
    trpc.video.recordStart.mutationOptions({
      onSuccess: () => {
        toast.success('Recording started');
        invalidate();
      },
      onError,
    }),
  );
  const sout = useMutation(
    trpc.video.soutStart.mutationOptions({
      onSuccess: (job) => {
        if (job.soutUrl) setLastSoutUrl(job.soutUrl);
        toast.success(
          job.soutUrl ? `Streaming: ${window.location.origin}${job.soutUrl}` : 'Stream-out started',
        );
        invalidate();
      },
      onError,
    }),
  );
  const retry = useMutation(
    trpc.video.jobRetry.mutationOptions({
      onSuccess: () => {
        toast.success('Retry queued');
        invalidate();
      },
      onError,
    }),
  );
  const cancel = useMutation(
    trpc.video.jobCancel.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const tsStart = useMutation(
    trpc.video.timeshiftStart.mutationOptions({
      onSuccess: (session) => {
        setTimeshiftId(session.id);
        toast.success('Timeshift buffering started');
      },
      onError,
    }),
  );
  const tsStop = useMutation(
    trpc.video.timeshiftStop.mutationOptions({
      onSuccess: (session) => toast.success(`Timeshift stopped — ${session.description}`),
      onError,
    }),
  );
  const tsExport = useMutation(
    trpc.video.timeshiftExport.mutationOptions({
      onSuccess: (result) => toast.success(`Exported ${result.outputPath}`),
      onError,
    }),
  );
  const disabled = !currentPath;
  // Shift+R (video.recordToggle): stop the running record job, else start one.
  const recordToggleRef = useRef<() => void>(() => undefined);
  recordToggleRef.current = () => {
    const running = (jobs.data ?? []).find(
      (job) => job.kind === 'record' && (job.status === 'running' || job.status === 'queued'),
    );
    if (running) {
      cancel.mutate({ id: running.id });
      toast.success('Recording stopped');
    } else if (currentPath) {
      record.mutate({
        path: currentPath,
        profileId: 'remux-mkv',
        outputDir: recordingDir,
        pattern: recordingPattern.trim() || null,
      });
    } else {
      toast.errorCopy({
        what: t('errorCopy.recordNoFileWhat'),
        action: t('errorCopy.recordNoFileAction'),
      });
    }
  };
  useEffect(() => {
    const onToggle = () => recordToggleRef.current();
    window.addEventListener('dockflow:video-record-toggle', onToggle);
    return () => window.removeEventListener('dockflow:video-record-toggle', onToggle);
  }, []);
  const soutOptions = {
    alsoRecord,
    alsoPushUrl: duplicatePush && pushUrl.trim() ? pushUrl.trim() : null,
    ttl: ttl.trim() === '' ? null : Math.min(255, Math.max(1, Math.round(Number(ttl) || 1))),
    sapAnnounce,
    sapName: currentPath.split('/').pop() ?? 'Dockflow stream',
  };
  const num = (value: string) => (value.trim() === '' ? null : Number(value));
  const customProfile = {
    container: custom.container,
    videoCodec: custom.videoCodec,
    audioCodec: custom.audioCodec,
    crf: num(custom.crf) === null ? null : Math.round(num(custom.crf)!),
    videoBitrateKbps: num(custom.videoBitrateKbps),
    audioBitrateKbps: num(custom.audioBitrateKbps),
    maxHeight: num(custom.maxHeight),
    fps: num(custom.fps),
    preset: custom.preset.trim() || null,
    faststart: custom.faststart,
  };
  const validation = validateCustomProfile(customProfile);
  const startConvert = () =>
    convert.mutate({
      paths: [currentPath],
      ...(useCustom ? { customProfile } : { profileId }),
      outputDir,
      options: {
        startSec: num(startSec),
        endSec: num(endSec),
        watermarkText: watermarkText.trim() || null,
        logoPath: logoPath.trim() || null,
        logoPosition,
        logoOpacity: Math.min(1, Math.max(0.05, Number(logoOpacity) || 0.85)),
        burnSubtitleStream: num(burnStream),
        rateControl: (advanced.rateControl || null) as 'crf' | 'abr' | 'cbr' | null,
        maxrateKbps: num(advanced.maxrateKbps),
        bufsizeKbps: num(advanced.bufsizeKbps),
        gopFrames: num(advanced.gopFrames),
        bFrames: num(advanced.bFrames),
        tune: advanced.tune.trim() || null,
        encoderProfile: advanced.encoderProfile.trim() || null,
        encoderLevel: advanced.encoderLevel.trim() || null,
        fragmentedMp4: advanced.fragmentedMp4,
      },
    });

  const selectClass = 'h-8 rounded-md border bg-background px-2 text-sm';
  return (
    <section className="flex flex-col gap-2 border-t pt-3" aria-label="Convert, record and stream">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        Convert · Record · Stream
      </h3>
      <label className="flex flex-col gap-1 text-xs">
        Profile
        <select
          className={selectClass}
          value={profileId}
          onChange={(event) => setProfileId(event.target.value)}
          aria-label="Convert profile"
        >
          {(profiles.data ?? []).map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex gap-2">
        <Input
          value={startSec}
          onChange={(e) => setStartSec(e.target.value)}
          placeholder="Start s"
          inputMode="decimal"
          aria-label="Trim start seconds"
        />
        <Input
          value={endSec}
          onChange={(e) => setEndSec(e.target.value)}
          placeholder="End s"
          inputMode="decimal"
          aria-label="Trim end seconds"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={disabled} onClick={() => setDialogOpen(true)}>
          <RefreshCw /> Convert…
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || record.isPending}
          onClick={() =>
            record.mutate({
              path: currentPath,
              profileId: 'remux-mkv',
              outputDir: recordingDir,
              pattern: recordingPattern.trim() || null,
            })
          }
        >
          <Circle className="text-destructive" /> Record
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || sout.isPending}
          onClick={() =>
            sout.mutate({ path: currentPath, destination: { kind: 'hls' }, ...soutOptions })
          }
        >
          <Radio /> Stream HLS
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || sout.isPending}
          onClick={() =>
            sout.mutate({ path: currentPath, destination: { kind: 'http' }, ...soutOptions })
          }
        >
          <Radio /> Stream HTTP
        </Button>
      </div>
      <div className="flex gap-2">
        <Input
          value={recordingDir}
          onChange={(e) => setRecordingDir(e.target.value)}
          placeholder="Recording directory"
          aria-label="Recording directory"
        />
        <Input
          value={recordingPattern}
          onChange={(e) => setRecordingPattern(e.target.value)}
          placeholder="{title}-{date}-{time}"
          aria-label="Recording filename pattern"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <History className="size-4 text-muted-foreground" />
        <Input
          className="w-20"
          value={windowMin}
          onChange={(e) => setWindowMin(e.target.value)}
          inputMode="numeric"
          aria-label="Timeshift window minutes"
        />
        <span className="text-xs text-muted-foreground">min buffer</span>
        {timeshiftId && timeshift.data?.running ? (
          <Button size="sm" variant="outline" onClick={() => tsStop.mutate({ id: timeshiftId })}>
            <Square /> Stop timeshift
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={disabled || tsStart.isPending}
            onClick={() =>
              tsStart.mutate({
                path: currentPath,
                windowSec: Math.max(1, Number(windowMin) || 30) * 60,
              })
            }
          >
            Start timeshift
          </Button>
        )}
        {timeshiftId ? (
          <>
            <Input
              className="w-24"
              value={behindSec}
              onChange={(e) => setBehindSec(e.target.value)}
              placeholder="Last s"
              inputMode="numeric"
              aria-label="Export last seconds (blank = all buffered)"
            />
            <Button
              size="sm"
              variant="outline"
              disabled={tsExport.isPending}
              onClick={() =>
                tsExport.mutate({
                  id: timeshiftId,
                  behindLiveSec: num(behindSec),
                  outputDir: recordingDir,
                  pattern: recordingPattern.trim() || null,
                })
              }
            >
              <Download /> Export buffer
            </Button>
          </>
        ) : null}
      </div>
      {timeshift.data ? (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          Timeshift {timeshift.data.running ? 'buffering' : 'stopped'}: {timeshift.data.description}
          {timeshift.data.error ? ` · ${timeshift.data.error}` : ''}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Input
          value={pushUrl}
          onChange={(e) => setPushUrl(e.target.value)}
          placeholder="rtmp://… / srt://…"
          aria-label="Stream-out destination URL"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || !pushUrl || sout.isPending}
          onClick={() =>
            sout.mutate({
              path: currentPath,
              destination: { kind: 'push', url: pushUrl },
              ...soutOptions,
              alsoPushUrl: null,
            })
          }
        >
          Push
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={alsoRecord}
            onChange={(e) => setAlsoRecord(e.target.checked)}
          />
          Also record
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={duplicatePush}
            onChange={(e) => setDuplicatePush(e.target.checked)}
          />
          Duplicate to push URL
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={sapAnnounce}
            onChange={(e) => setSapAnnounce(e.target.checked)}
          />
          SAP announce (multicast)
        </label>
        <Input
          className="w-20"
          value={ttl}
          onChange={(e) => setTtl(e.target.value)}
          placeholder="TTL"
          inputMode="numeric"
          aria-label="Multicast TTL for udp/rtp stream-out"
        />
      </div>
      {soutCatalogue.data ? (
        <p className="text-xs text-muted-foreground">
          Hardware encoders:{' '}
          {soutCatalogue.data.hardwareEncoders
            .map((family) => `${family.label} — ${family.status}`)
            .join(' · ')}
        </p>
      ) : null}
      {disabled ? (
        <p className="text-xs text-muted-foreground">
          Open a file to convert, record or stream it.
        </p>
      ) : null}
      <VideoWatchSection currentPath={currentPath} lastSoutUrl={lastSoutUrl} />
      <ul className="flex flex-col gap-1" aria-label="Video jobs">
        {(jobs.data ?? []).slice(0, 8).map((job) => (
          <li key={job.id} className="flex flex-wrap items-center gap-2 text-xs">
            <Tip content={job.outputPath ?? job.label}>
              <span className="min-w-0 flex-1 truncate">
                {job.kind} · {job.status}
                {job.progressPct !== null && job.status === 'running' ? ` ${job.progressPct}%` : ''}
                {job.elapsedSec !== null && job.status === 'running' ? ` · ${job.elapsedSec}s` : ''}
                {job.outputPath ? ` · ${job.outputPath}` : ''}
                {job.error ? ` · ${job.error}` : ''}
              </span>
            </Tip>
            {job.canRetry ? (
              <Button
                size="sm"
                variant="outline"
                disabled={retry.isPending}
                onClick={() => retry.mutate({ id: job.id })}
              >
                Retry
              </Button>
            ) : null}
            {job.status === 'running' || job.status === 'queued' ? (
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                aria-label={`Stop ${job.label}`}
                onClick={() => cancel.mutate({ id: job.id })}
              >
                {job.kind === 'record' || job.kind.startsWith('sout') ? <Square /> : <X />}
              </Button>
            ) : null}
            {job.status === 'failed' && job.logTail ? (
              <details className="w-full">
                <summary className="cursor-pointer text-muted-foreground">ffmpeg log</summary>
                <pre className="max-h-32 overflow-auto whitespace-pre-wrap">
                  {job.logTail.slice(-2000)}
                </pre>
              </details>
            ) : null}
          </li>
        ))}
      </ul>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convert</DialogTitle>
            <DialogDescription>
              {currentPath || 'No source'} → {outputDir}
            </DialogDescription>
          </DialogHeader>
          <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto text-xs">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={useCustom}
                onChange={(e) => setUseCustom(e.target.checked)}
              />
              Custom profile
            </label>
            {useCustom ? (
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  Container
                  <select
                    className={selectClass}
                    value={custom.container}
                    onChange={(e) =>
                      setCustom({ ...custom, container: e.target.value as typeof custom.container })
                    }
                    aria-label="Custom container"
                  >
                    {CONTAINERS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  Video codec
                  <select
                    className={selectClass}
                    value={custom.videoCodec ?? ''}
                    onChange={(e) =>
                      setCustom({
                        ...custom,
                        videoCodec: (e.target.value || null) as typeof custom.videoCodec,
                      })
                    }
                    aria-label="Custom video codec"
                  >
                    <option value="">none</option>
                    {VIDEO_CODECS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  Audio codec
                  <select
                    className={selectClass}
                    value={custom.audioCodec ?? ''}
                    onChange={(e) =>
                      setCustom({
                        ...custom,
                        audioCodec: (e.target.value || null) as typeof custom.audioCodec,
                      })
                    }
                    aria-label="Custom audio codec"
                  >
                    <option value="">none</option>
                    {AUDIO_CODECS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-col gap-1">
                  CRF
                  <Input
                    value={custom.crf}
                    onChange={(e) => setCustom({ ...custom, crf: e.target.value })}
                    inputMode="numeric"
                    aria-label="Custom CRF"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  Video kbps
                  <Input
                    value={custom.videoBitrateKbps}
                    onChange={(e) => setCustom({ ...custom, videoBitrateKbps: e.target.value })}
                    inputMode="numeric"
                    aria-label="Custom video bitrate"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  Audio kbps
                  <Input
                    value={custom.audioBitrateKbps}
                    onChange={(e) => setCustom({ ...custom, audioBitrateKbps: e.target.value })}
                    inputMode="numeric"
                    aria-label="Custom audio bitrate"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  Max height
                  <Input
                    value={custom.maxHeight}
                    onChange={(e) => setCustom({ ...custom, maxHeight: e.target.value })}
                    inputMode="numeric"
                    aria-label="Custom max height"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  FPS
                  <Input
                    value={custom.fps}
                    onChange={(e) => setCustom({ ...custom, fps: e.target.value })}
                    inputMode="decimal"
                    aria-label="Custom fps"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  Preset
                  <Input
                    value={custom.preset}
                    onChange={(e) => setCustom({ ...custom, preset: e.target.value })}
                    aria-label="Custom encoder preset"
                  />
                </div>
                <label className="flex items-center gap-2 pt-5">
                  <input
                    type="checkbox"
                    checked={custom.faststart}
                    onChange={(e) => setCustom({ ...custom, faststart: e.target.checked })}
                  />
                  Faststart
                </label>
                {validation.errors.map((error) => (
                  <p key={error} className="col-span-2 text-destructive">
                    {error}
                  </p>
                ))}
                {validation.warnings.map((warning) => (
                  <p key={warning} className="col-span-2 text-muted-foreground">
                    {warning}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">
                Profile: {(profiles.data ?? []).find((p) => p.id === profileId)?.label ?? profileId}
                {startSec || endSec ? ` · trim ${startSec || '0'}s–${endSec || 'end'}` : ''}
              </p>
            )}
            <div className="flex flex-col gap-1">
              Destination folder
              <Input
                value={outputDir}
                onChange={(e) => setOutputDir(e.target.value)}
                aria-label="Convert destination folder"
              />
            </div>
            <div className="flex flex-col gap-1">
              Watermark text
              <Input
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                aria-label="Watermark text"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 flex flex-col gap-1">
                Logo image (workspace path)
                <Input
                  value={logoPath}
                  onChange={(e) => setLogoPath(e.target.value)}
                  placeholder="assets/logo.png"
                  aria-label="Logo image path"
                />
              </div>
              <label className="flex flex-col gap-1">
                Position
                <select
                  className={selectClass}
                  value={logoPosition}
                  onChange={(e) => setLogoPosition(e.target.value as LogoPosition)}
                  aria-label="Logo position"
                >
                  {LOGO_POSITIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                Logo opacity
                <Input
                  value={logoOpacity}
                  onChange={(e) => setLogoOpacity(e.target.value)}
                  inputMode="decimal"
                  aria-label="Logo opacity"
                />
              </div>
              <div className="flex flex-col gap-1">
                Burn subtitle stream #
                <Input
                  value={burnStream}
                  onChange={(e) => setBurnStream(e.target.value)}
                  inputMode="numeric"
                  placeholder="text or bitmap (PGS)"
                  aria-label="Burn subtitle stream index"
                />
              </div>
            </div>

            <fieldset className="grid grid-cols-2 gap-2">
              <legend className="col-span-2 font-medium">Advanced encoding</legend>
              <label className="flex flex-col gap-1">
                Rate control
                <select
                  className={selectClass}
                  value={advanced.rateControl}
                  onChange={(e) => setAdvanced({ ...advanced, rateControl: e.target.value })}
                  aria-label="Rate control"
                >
                  <option value="">profile default</option>
                  <option value="crf">CRF quality</option>
                  <option value="abr">ABR bitrate</option>
                  <option value="cbr">CBR constant</option>
                </select>
              </label>
              {(
                [
                  ['maxrateKbps', 'Maxrate kbps'],
                  ['bufsizeKbps', 'Bufsize kbps'],
                  ['gopFrames', 'GOP keyframe frames'],
                  ['bFrames', 'B-frames'],
                  ['tune', 'Tune (film, animation…)'],
                  ['encoderProfile', 'Encoder profile'],
                  ['encoderLevel', 'Encoder level (4.1)'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex flex-col gap-1">
                  {label}
                  <Input
                    value={advanced[key]}
                    onChange={(e) => setAdvanced({ ...advanced, [key]: e.target.value })}
                    aria-label={label}
                  />
                </div>
              ))}
              <label className="flex items-center gap-2 pt-5">
                <input
                  type="checkbox"
                  checked={advanced.fragmentedMp4}
                  onChange={(e) => setAdvanced({ ...advanced, fragmentedMp4: e.target.checked })}
                />
                Fragmented MP4
              </label>
            </fieldset>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={disabled || convert.isPending || (useCustom && !validation.ok)}
              onClick={startConvert}
            >
              Start conversion
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
