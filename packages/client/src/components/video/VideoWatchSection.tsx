import { useMutation, useQuery } from '@tanstack/react-query';
import { Pause, Play, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { errorReason } from '@/lib/microcopy/error-reason';
import { useTRPC } from '@/lib/trpc';
import { validateWatchJoinCode } from '@/lib/validate-watch-join-code';
import { watchDriftAction } from '@/lib/watch-drift-action';

/** Watch together (§21/§32): create a room from the open file (the
 * last tokenised sout HLS URL rides along so guests can watch),
 * join by code, host transport controls, projected position with
 * drift readout, participants and chat. State polls every 2 s;
 * the server clock projection keeps guests in sync. */

function formatClock(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

export function VideoWatchSection({
  currentPath,
  lastSoutUrl,
}: {
  currentPath: string;
  lastSoutUrl: string | null;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [code, setCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [seekSec, setSeekSec] = useState('');
  const [chatText, setChatText] = useState('');
  const [localPosition, setLocalPosition] = useState('');
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});

  const room = useQuery(
    trpc.video.watchRoomState.queryOptions(
      { code },
      { enabled: code.length === 8, refetchInterval: 2000 },
    ),
  );
  const onError = (error: unknown) =>
    toast.errorCopy({
      what: t('errorCopy.watchRoomWhat'),
      why: errorReason(error),
      action: t('errorCopy.watchRoomAction'),
      preserved: t('errorCopy.watchRoomPreserved'),
    });
  const create = useMutation(
    trpc.video.watchRoomCreate.mutationOptions({
      onSuccess: (data) => {
        setCode(data.code);
        toast.success(`Watch room ${data.code} created — share the code`);
      },
      onError,
    }),
  );
  const join = useMutation(
    trpc.video.watchRoomJoin.mutationOptions({
      onSuccess: (data) => setCode(data.code),
      onError,
    }),
  );
  const command = useMutation(trpc.video.watchRoomCommand.mutationOptions({ onError }));
  const chat = useMutation(
    trpc.video.watchRoomAgent.mutationOptions({
      onSuccess: () => setChatText(''),
      onError,
    }),
  );
  const leave = useMutation(
    trpc.video.watchRoomLeave.mutationOptions({
      onSuccess: () => setCode(''),
      onError,
    }),
  );

  const data = room.data;
  const projected = data?.projectedPositionSec ?? 0;
  const local = Number(localPosition);
  const drift =
    data && localPosition.trim() !== '' && Number.isFinite(local) ? local - projected : null;

  useEffect(() => {
    if (room.isError && code) setCode('');
  }, [room.isError, code]);

  const joinErrors = submitted.join
    ? validateWatchJoinCode(joinCode, {
        label: t('video.watch.roomCode'),
        required: t('formFieldRequired'),
        tooShort: t('video.watch.roomCodeTooShort'),
      })
    : [];
  const chatErrors = submitted.chat
    ? validateRequiredText(
        [{ fieldId: 'video-watch-chat', label: t('video.watch.chatMessage'), value: chatText }],
        t('formFieldRequired'),
      )
    : [];

  const submitJoin = () => {
    setSubmitted((prev) => ({ ...prev, join: true }));
    const errors = validateWatchJoinCode(joinCode, {
      label: t('video.watch.roomCode'),
      required: t('formFieldRequired'),
      tooShort: t('video.watch.roomCodeTooShort'),
    });
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    join.mutate({ code: joinCode.trim() });
  };

  const submitChat = () => {
    if (!data) return;
    setSubmitted((prev) => ({ ...prev, chat: true }));
    const errors = validateRequiredText(
      [{ fieldId: 'video-watch-chat', label: t('video.watch.chatMessage'), value: chatText }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    chat.mutate({ code: data.code, text: chatText.trim() });
  };

  return (
    <section className="flex flex-col gap-2 border-t pt-3" aria-label="Watch together">
      <h4 className="flex items-center gap-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        <Users className="size-3.5" /> Watch together
      </h4>
      {!data ? (
        <div className="grid gap-2">
          <FormErrorSummary errors={joinErrors} />
          <div className="flex flex-wrap items-end gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!currentPath || create.isPending}
              onClick={() =>
                create.mutate({
                  path: currentPath,
                  title: currentPath.split('/').pop() ?? currentPath,
                  streamUrl: lastSoutUrl,
                })
              }
            >
              Create room
            </Button>
            <span className="grid gap-1">
              <Label htmlFor="video-watch-join-code" className="text-xs">
                {t('video.watch.roomCode')}
                <RequiredMark />
              </Label>
              <Input
                id="video-watch-join-code"
                aria-required
                aria-invalid={joinErrors[0] ? true : undefined}
                aria-describedby={joinErrors[0] ? 'video-watch-join-code-error' : undefined}
                className="w-28 uppercase"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={t('video.watch.roomCode')}
                onKeyDown={(e) => e.key === 'Enter' && submitJoin()}
              />
              {joinErrors[0] ? (
                <span id="video-watch-join-code-error" className="text-xs text-destructive">
                  {joinErrors[0].message}
                </span>
              ) : null}
            </span>
            <Button size="sm" variant="outline" disabled={join.isPending} onClick={submitJoin}>
              Join
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            Room <span className="font-mono font-semibold text-foreground">{data.code}</span> ·{' '}
            {data.state.title} · {data.state.playing ? 'playing' : 'paused'} at{' '}
            {formatClock(projected)}
            {data.state.durationSec ? ` / ${formatClock(data.state.durationSec)}` : ''} · rate{' '}
            {data.state.rate}× · {data.participants.length} watching (
            {data.participants
              .map((p) => `${p.name}${p.role === 'host' ? ' (host)' : ''}`)
              .join(', ')}
            )
          </p>
          {data.state.streamUrl ? (
            <p className="truncate text-xs text-muted-foreground">
              Stream: <span className="font-mono">{data.state.streamUrl}</span>
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              No sout stream attached — start Stream HLS first, then create the room, so guests can
              watch the same feed.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                command.mutate({
                  code: data.code,
                  command: data.state.playing ? { kind: 'pause' } : { kind: 'play' },
                })
              }
            >
              {data.state.playing ? <Pause /> : <Play />}
              {data.state.playing ? 'Pause for everyone' : 'Play for everyone'}
            </Button>
            <Input
              className="w-20"
              value={seekSec}
              onChange={(e) => setSeekSec(e.target.value)}
              placeholder="Seek s"
              inputMode="decimal"
              aria-label="Seek everyone to seconds"
            />
            <Button
              size="sm"
              variant="outline"
              disabled={!seekSec}
              onClick={() =>
                command.mutate({
                  code: data.code,
                  command: { kind: 'seek', positionSec: Math.max(0, Number(seekSec) || 0) },
                })
              }
            >
              Seek all
            </Button>
            {[0.5, 1, 1.5, 2].map((rate) => (
              <Button
                key={rate}
                size="sm"
                variant={data.state.rate === rate ? 'default' : 'ghost'}
                onClick={() => command.mutate({ code: data.code, command: { kind: 'rate', rate } })}
              >
                {rate}×
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => leave.mutate({ code: data.code })}>
              Leave
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Input
              className="w-28"
              value={localPosition}
              onChange={(e) => setLocalPosition(e.target.value)}
              placeholder="Your position s"
              inputMode="decimal"
              aria-label="Your player position in seconds for drift check"
            />
            {drift !== null ? (
              <span className="text-xs text-muted-foreground">
                Drift {drift >= 0 ? '+' : ''}
                {drift.toFixed(1)}s → {watchDriftAction(drift)}
                {watchDriftAction(drift) === 'seek'
                  ? ` (seek to ${formatClock(projected)})`
                  : watchDriftAction(drift) === 'nudge'
                    ? ' (nudge rate briefly)'
                    : ' (in sync)'}
              </span>
            ) : null}
          </div>
          <ul className="flex max-h-32 flex-col gap-1 overflow-y-auto" aria-label="Room chat">
            {data.chat.map((message) => (
              <li key={message.id} className="text-xs">
                <span className="font-semibold">{message.name}:</span> {message.text}
              </li>
            ))}
          </ul>
          <div className="grid gap-2">
            <FormErrorSummary errors={chatErrors} />
            <div className="flex items-end gap-2">
              <span className="grid flex-1 gap-1">
                <Label htmlFor="video-watch-chat" className="text-xs">
                  {t('video.watch.chatMessage')}
                  <RequiredMark />
                </Label>
                <Input
                  id="video-watch-chat"
                  aria-required
                  aria-invalid={chatErrors[0] ? true : undefined}
                  aria-describedby={chatErrors[0] ? 'video-watch-chat-error' : undefined}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Message the room…"
                  onKeyDown={(e) => e.key === 'Enter' && submitChat()}
                />
                {chatErrors[0] ? (
                  <span id="video-watch-chat-error" className="text-xs text-destructive">
                    {chatErrors[0].message}
                  </span>
                ) : null}
              </span>
              <Button size="sm" variant="outline" disabled={chat.isPending} onClick={submitChat}>
                Send
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
