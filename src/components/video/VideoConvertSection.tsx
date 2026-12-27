import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Circle, Radio, RefreshCw, Square, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { useTRPC } from '@/lib/trpc';

/** Video slice 4 sidebar section: convert current file with a profile,
 * record (realtime copy/transcode), stream out (tokenised HLS or push
 * RTMP/SRT/UDP), and the server job list with progress + cancel.
 * Jobs live server-side and survive panel close. */

export function VideoConvertSection({ currentPath }: { currentPath: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [profileId, setProfileId] = useState('mp4-h264');
  const [startSec, setStartSec] = useState('');
  const [endSec, setEndSec] = useState('');
  const [pushUrl, setPushUrl] = useState('');
  const profiles = useQuery(trpc.video.convertProfiles.queryOptions());
  const jobs = useQuery(trpc.video.jobs.queryOptions(undefined, { refetchInterval: 2000 }));
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: [['video', 'jobs']] });
  const onError = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : 'Video job failed');
  const convert = useMutation(
    trpc.video.convert.mutationOptions({
      onSuccess: () => {
        toast.success('Conversion queued');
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
        toast.success(
          job.soutUrl ? `Streaming: ${window.location.origin}${job.soutUrl}` : 'Stream-out started',
        );
        invalidate();
      },
      onError,
    }),
  );
  const cancel = useMutation(
    trpc.video.jobCancel.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const disabled = !currentPath;
  const num = (value: string) => (value.trim() === '' ? null : Number(value));

  return (
    <section className="flex flex-col gap-2 border-t pt-3" aria-label="Convert, record and stream">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        Convert · Record · Stream
      </h3>
      <label className="flex flex-col gap-1 text-xs">
        Profile
        <select
          className="h-8 rounded-md border bg-background px-2 text-sm"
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
          onChange={(event) => setStartSec(event.target.value)}
          placeholder="Start s"
          inputMode="decimal"
          aria-label="Trim start seconds"
        />
        <Input
          value={endSec}
          onChange={(event) => setEndSec(event.target.value)}
          placeholder="End s"
          inputMode="decimal"
          aria-label="Trim end seconds"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={disabled || convert.isPending}
          onClick={() =>
            convert.mutate({
              paths: [currentPath],
              profileId,
              options: { startSec: num(startSec), endSec: num(endSec) },
            })
          }
        >
          <RefreshCw /> Convert
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || record.isPending}
          onClick={() => record.mutate({ path: currentPath, profileId: 'remux-mkv' })}
        >
          <Circle className="text-destructive" /> Record
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || sout.isPending}
          onClick={() => sout.mutate({ path: currentPath, destination: { kind: 'hls' } })}
        >
          <Radio /> Stream HLS
        </Button>
      </div>
      <div className="flex gap-2">
        <Input
          value={pushUrl}
          onChange={(event) => setPushUrl(event.target.value)}
          placeholder="rtmp://… / srt://…"
          aria-label="Stream-out destination URL"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || !pushUrl || sout.isPending}
          onClick={() =>
            sout.mutate({ path: currentPath, destination: { kind: 'push', url: pushUrl } })
          }
        >
          Push
        </Button>
      </div>
      {disabled ? (
        <p className="text-xs text-muted-foreground">
          Open a file to convert, record or stream it.
        </p>
      ) : null}
      <ul className="flex flex-col gap-1" aria-label="Video jobs">
        {(jobs.data ?? []).slice(0, 8).map((job) => (
          <li key={job.id} className="flex items-center gap-2 text-xs">
            <span className="min-w-0 flex-1 truncate" title={job.outputPath ?? job.label}>
              {job.kind} · {job.status}
              {job.progressPct !== null && job.status === 'running' ? ` ${job.progressPct}%` : ''}
              {job.elapsedSec !== null && job.status === 'running' ? ` · ${job.elapsedSec}s` : ''}
              {job.outputPath ? ` · ${job.outputPath}` : ''}
              {job.error ? ` · ${job.error}` : ''}
            </span>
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
          </li>
        ))}
      </ul>
    </section>
  );
}
