import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Pause, Play, SkipForward, Sparkles, Trash2, Webhook } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MUSIC_AUTOMATION_EVENTS,
  MUSIC_MCP_PROMPTS,
  MUSIC_MCP_RESOURCES,
  type MusicAutomationEventType,
} from '../../functions/music-automation';
import { getMusicHost } from '../music-host/get-music-host';

/**
 * Music slice 23: MCP & automation view — now-playing readout with
 * agent-style transport, natural-language smart-playlist builder
 * (preview explanations, then create), webhook subscriptions with
 * delivery outcomes, and the MCP resources/prompts catalogue. Every
 * action runs through the same music.* procedures MCP agents use.
 */
export function MusicAutomationView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const queryClient = useQueryClient();
  const [request, setRequest] = useState('');
  const [hookName, setHookName] = useState('');
  const [hookUrl, setHookUrl] = useState('');
  const [hookEvents, setHookEvents] = useState<MusicAutomationEventType[]>(['track.change']);
  const [createdSecret, setCreatedSecret] = useState('');

  const nowPlaying = useQuery({
    ...trpc.music.nowPlaying.queryOptions(),
    refetchInterval: 4000,
  });
  const hooks = useQuery(trpc.music.automationHooks.queryOptions());
  const events = useQuery(trpc.music.automationEvents.queryOptions());
  const control = useMutation(trpc.music.playbackControl.mutationOptions());
  const smartFromText = useMutation(trpc.music.smartPlaylistFromText.mutationOptions());
  const createHook = useMutation(trpc.music.createAutomationHook.mutationOptions());
  const deleteHook = useMutation(trpc.music.deleteAutomationHook.mutationOptions());
  const testHook = useMutation(trpc.music.testAutomationHook.mutationOptions());

  const invalidate = () => {
    fireAndForget(
      'invalidate music automation hooks queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.automationHooks.queryKey() }),
    );
    fireAndForget(
      'invalidate music automation events queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.automationEvents.queryKey() }),
    );
    fireAndForget(
      'invalidate music playlists queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.playlists.queryKey() }),
    );
  };
  const onError = (error: { message: string }) =>
    toast.add({ type: 'error', title: error.message });

  const current = nowPlaying.data?.current;
  const preview = smartFromText.data;

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Bot className="size-5" /> {t('music.automation')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('music.automationHint')}</p>
        <div className="mt-3 flex items-center gap-3 rounded-md border p-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {current ? `${current.title} — ${current.artist}` : t('music.devicesNothingPlaying')}
            </p>
            <p className="text-xs text-muted-foreground">
              {nowPlaying.data?.device
                ? `${nowPlaying.data.device.name} · ${nowPlaying.data.queueLength} ${t('music.queue')}`
                : t('music.automationNoDevice')}
            </p>
          </div>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="rounded-md border p-2"
            aria-label={nowPlaying.data?.playing ? t('music.devicesPause') : t('music.devicesPlay')}
            onClick={() =>
              control.mutate(
                { action: 'toggle' },
                { onSuccess: () => void nowPlaying.refetch(), onError },
              )
            }
          >
            {nowPlaying.data?.playing ? <Pause className="size-4" /> : <Play className="size-4" />}
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="rounded-md border p-2"
            aria-label={t('music.automationNext')}
            onClick={() =>
              control.mutate(
                { action: 'next' },
                { onSuccess: () => void nowPlaying.refetch(), onError },
              )
            }
          >
            <SkipForward className="size-4" />
          </Button>
        </div>
      </section>

      <section>
        <h3 className="flex items-center gap-2 font-medium">
          <Sparkles className="size-4" /> {t('music.automationSmartTitle')}
        </h3>
        <p className="text-sm text-muted-foreground">{t('music.automationSmartHint')}</p>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (request.trim()) {
              smartFromText.mutate({ text: request.trim(), create: false }, { onError });
            }
          }}
        >
          <Input
            value={request}
            onChange={(event) => setRequest(event.target.value)}
            placeholder={t('music.automationSmartPlaceholder')}
            aria-label={t('music.automationSmartPlaceholder')}
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Button
            variant="plain"
            size="none"
            type="submit"
            className="rounded-md border px-3 py-1.5 text-sm"
          >
            {t('music.automationPreview')}
          </Button>
        </form>
        {preview && (
          <div className="mt-2 rounded-md border p-3 text-sm">
            <p className="font-medium">
              {preview.name} · {preview.count} {t('music.automationMatches')}
            </p>
            <ul className="mt-1 list-disc ps-5 text-muted-foreground">
              {preview.explanations.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {!preview.playlist && (
              <Button
                variant="plain"
                size="none"
                type="button"
                className="mt-2 rounded-md border px-3 py-1.5"
                onClick={() =>
                  smartFromText.mutate(
                    { text: request.trim(), create: true },
                    {
                      onSuccess: () => {
                        toast.add({ type: 'success', title: t('music.automationCreated') });
                        invalidate();
                      },
                      onError,
                    },
                  )
                }
              >
                {t('music.automationCreatePlaylist')}
              </Button>
            )}
          </div>
        )}
      </section>

      <section>
        <h3 className="flex items-center gap-2 font-medium">
          <Webhook className="size-4" /> {t('music.automationHooksTitle')}
        </h3>
        <p className="text-sm text-muted-foreground">{t('music.automationHooksHint')}</p>
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            createHook.mutate(
              { name: hookName.trim(), url: hookUrl.trim(), events: hookEvents },
              {
                onSuccess: (hook) => {
                  setCreatedSecret(hook.secret);
                  setHookName('');
                  setHookUrl('');
                  invalidate();
                },
                onError,
              },
            );
          }}
        >
          <Input
            value={hookName}
            onChange={(event) => setHookName(event.target.value)}
            placeholder={t('music.automationHookName')}
            aria-label={t('music.automationHookName')}
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Input
            value={hookUrl}
            onChange={(event) => setHookUrl(event.target.value)}
            placeholder="https://…"
            aria-label="Webhook address"
            className="min-w-64 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Button
            variant="plain"
            size="none"
            type="submit"
            className="rounded-md border px-3 py-1.5 text-sm"
          >
            {t('music.create')}
          </Button>
        </form>
        <div className="mt-2 flex flex-wrap gap-2">
          {MUSIC_AUTOMATION_EVENTS.map((eventType) => (
            <label key={eventType} className="flex items-center gap-1 text-xs">
              <Checkbox
                checked={hookEvents.includes(eventType)}
                onCheckedChange={(event) =>
                  setHookEvents((currentEvents) =>
                    event
                      ? [...currentEvents, eventType]
                      : currentEvents.filter((entry) => entry !== eventType),
                  )
                }
              />
              {eventType}
            </label>
          ))}
        </div>
        {createdSecret && (
          <p className="mt-2 break-all rounded-md border p-2 text-xs">
            {t('music.automationSecretOnce')}: <code>{createdSecret}</code>
          </p>
        )}
        <div className="mt-3 flex flex-col gap-2">
          {(hooks.data ?? []).map((hook) => (
            <div key={hook.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{hook.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {hook.url} · {hook.events.join(', ')}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
                onClick={() =>
                  testHook.mutate(
                    { id: hook.id },
                    {
                      onSuccess: (delivery) => {
                        toast.add({
                          type: delivery?.status === 'delivered' ? 'success' : 'error',
                          title:
                            delivery?.status === 'delivered'
                              ? t('music.automationTestOk')
                              : (delivery?.error ?? t('music.automationTestFailed')),
                        });
                        invalidate();
                      },
                      onError,
                    },
                  )
                }
              >
                {t('music.automationTest')}
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                className="rounded-md border p-1.5"
                aria-label={t('music.automationDeleteHook')}
                onClick={() =>
                  deleteHook.mutate({ id: hook.id }, { onSuccess: invalidate, onError })
                }
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          {hooks.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('music.automationHooksEmpty')}</p>
          )}
        </div>
        {(events.data?.deliveries.length ?? 0) > 0 && (
          <ul className="mt-2 text-xs text-muted-foreground">
            {events.data?.deliveries.slice(0, 8).map((delivery) => (
              <li key={`${delivery.eventId}-${delivery.attemptedAt}`}>
                {delivery.type} · {delivery.status}
                {delivery.httpStatus ? ` · HTTP ${delivery.httpStatus}` : ''}
                {delivery.error ? ` · ${delivery.error}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="font-medium">{t('music.automationMcpTitle')}</h3>
        <p className="text-sm text-muted-foreground">{t('music.automationMcpHint')}</p>
        <ul className="mt-2 text-xs text-muted-foreground">
          {MUSIC_MCP_RESOURCES.map((resource) => (
            <li key={resource.uri}>
              <code>{resource.uri}</code> — {resource.title}
            </li>
          ))}
          {MUSIC_MCP_PROMPTS.map((prompt) => (
            <li key={prompt.name}>
              <code>{prompt.name}</code> — {prompt.title}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
