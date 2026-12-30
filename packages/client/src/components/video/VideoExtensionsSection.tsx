import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Blocks, Play, Plus, Smartphone, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
import { activeExtensions } from '@/lib/active-extensions';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { normalizeExtensionState } from '@/lib/normalize-extension-state';
import { useTRPC } from '@/lib/trpc';
import { validateExtensionManifest } from '@/lib/validate-extension-manifest';
import type { ExtensionState, RemoteCommand } from '@/lib/video-extensions';

/**
 * Video slice 21 (parity §25): declarative extension registry
 * (sources / playlist parsers / metadata fetchers / filter presets),
 * control catalogue readout, and phone-remote pairing. Extension
 * state persists in localStorage (settings sync carries account
 * state); manifests are validated data, never executed code.
 */

const STATE_KEY = 'dockflow.video.extensions';

function loadState(): ExtensionState {
  try {
    return normalizeExtensionState(JSON.parse(readScopedMirror(STATE_KEY) ?? 'null'));
  } catch {
    return normalizeExtensionState(null);
  }
}

export function VideoExtensionsSection({
  currentTitle,
  onPlayUrl,
  onApplyFilter,
  onRemoteCommand,
}: {
  currentTitle: string;
  onPlayUrl: (url: string) => void;
  onApplyFilter: (chain: string) => void;
  onRemoteCommand: (command: RemoteCommand) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [state, setState] = useState<ExtensionState>(() => loadState());
  const [manifestText, setManifestText] = useState('');
  const [resolveUrl, setResolveUrl] = useState('');
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});
  const [remote, setRemote] = useState<{ code: string; path: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [lastRemote, setLastRemote] = useState<string | null>(null);
  const commandRef = useRef(onRemoteCommand);
  commandRef.current = onRemoteCommand;

  const catalogue = useQuery(trpc.video.extensionCatalogue.queryOptions());
  const remoteStatus = useQuery(trpc.video.remoteStatus.queryOptions());

  const persist = (next: ExtensionState) => {
    setState(next);
    writeScopedMirror(STATE_KEY, JSON.stringify(next));
  };

  const resolve = useMutation(
    trpc.video.extensionResolve.mutationOptions({
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const metadata = useMutation(
    trpc.video.extensionMetadata.mutationOptions({
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const remoteCreate = useMutation(
    trpc.video.remoteCreate.mutationOptions({
      onSuccess: async (result) => {
        setRemote({ code: result.code, path: result.path });
        try {
          const { default: QRCode } = await import('qrcode');
          setQr(
            await QRCode.toDataURL(`${window.location.origin}${result.path}`, {
              width: 200,
              margin: 1,
            }),
          );
        } catch {
          setQr(null);
        }
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const remoteRevoke = useMutation(
    trpc.video.remoteRevoke.mutationOptions({
      onSuccess: () => {
        setRemote(null);
        setQr(null);
      },
    }),
  );
  const remotePoll = useMutation(trpc.video.remotePoll.mutationOptions());
  const pollRef = useRef(remotePoll.mutateAsync);
  pollRef.current = remotePoll.mutateAsync;

  const paired = remote !== null || (remoteStatus.data?.paired ?? false);
  useEffect(() => {
    if (!paired) return;
    const timer = setInterval(() => {
      void pollRef
        .current()
        .then((result) => {
          for (const entry of result.commands) {
            commandRef.current(entry.command);
            setLastRemote(entry.command.kind);
          }
        })
        .catch((error) => {
          ignoreCaughtError(
            'poll video remote commands',
            error,
            'a failed poll is retried on the next interval tick',
          );
        });
    }, 1500);
    return () => clearInterval(timer);
  }, [paired]);

  const extensions = activeExtensions(state);
  const manifestErrors = submitted.manifest
    ? validateRequiredText(
        [
          {
            fieldId: 'video-extension-manifest',
            label: 'Extension manifest JSON',
            value: manifestText,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const resolveErrors = submitted.resolve
    ? validateRequiredText(
        [
          {
            fieldId: 'video-extension-resolve-url',
            label: 'Feed / playlist URL',
            value: resolveUrl,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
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
  const importManifest = () => {
    if (
      !requireField('manifest', 'video-extension-manifest', 'Extension manifest JSON', manifestText)
    )
      return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(manifestText);
    } catch {
      toast.add({ title: 'Manifest is not valid JSON' });
      return;
    }
    const checked = validateExtensionManifest(parsed);
    if (!checked.ok || !checked.extension) {
      toast.add({ title: checked.errors.join('; ') });
      return;
    }
    persist(
      normalizeExtensionState({
        userExtensions: [
          ...state.userExtensions.filter((ext) => ext.id !== checked.extension?.id),
          checked.extension,
        ],
        disabledBuiltinIds: state.disabledBuiltinIds,
      }),
    );
    setManifestText('');
    setSubmitted((prev) => ({ ...prev, manifest: false }));
    toast.add({ title: `Extension "${checked.extension.name}" added` });
  };

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Blocks className="size-4" /> Extensions &amp; control
      </div>
      <p className="text-xs text-muted-foreground">
        Declarative extensions (no arbitrary code): sources, playlist parsers, metadata fetchers and
        allowlisted filter presets.
      </p>
      <div className="flex flex-col gap-1">
        {extensions.map((ext) => (
          <div key={ext.id} className="flex items-center gap-2 text-sm">
            <Tip content={ext.description}>
              <span className="min-w-0 flex-1 truncate">
                {ext.name}{' '}
                <span className="text-xs text-muted-foreground">
                  {ext.kind}
                  {ext.builtin ? ' · built-in' : ''}
                </span>
              </span>
            </Tip>
            {ext.kind === 'filter' && ext.filter ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onApplyFilter(ext.filter?.chain ?? '')}
              >
                Apply
              </Button>
            ) : null}
            {ext.kind === 'metadata-fetcher' ? (
              <Button
                size="sm"
                variant="outline"
                disabled={!currentTitle || metadata.isPending}
                onClick={() => metadata.mutate({ manifest: ext, title: currentTitle, year: null })}
              >
                Look up
              </Button>
            ) : null}
            {ext.builtin ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  persist({ ...state, disabledBuiltinIds: [...state.disabledBuiltinIds, ext.id] })
                }
              >
                Disable
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={`Remove ${ext.name}`}
                onClick={() =>
                  persist({
                    ...state,
                    userExtensions: state.userExtensions.filter((entry) => entry.id !== ext.id),
                  })
                }
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        ))}
        {state.disabledBuiltinIds.length > 0 ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => persist({ ...state, disabledBuiltinIds: [] })}
          >
            Re-enable built-ins ({state.disabledBuiltinIds.length} disabled)
          </Button>
        ) : null}
      </div>
      {metadata.data ? (
        <p className="text-xs text-muted-foreground">
          {metadata.data.provider}: {metadata.data.posters.length} poster(s),{' '}
          {metadata.data.subtitles.length} subtitle file(s)
          {metadata.data.posters[0] ? ` · ${metadata.data.posters[0]}` : ''}
        </p>
      ) : null}
      <FormErrorSummary errors={manifestErrors} />
      <label htmlFor="video-extension-manifest" className="text-xs text-muted-foreground">
        Extension manifest JSON
        <RequiredMark />
      </label>
      <textarea
        id="video-extension-manifest"
        aria-required
        aria-invalid={manifestErrors[0] ? true : undefined}
        aria-describedby={manifestErrors[0] ? 'video-extension-manifest-error' : undefined}
        value={manifestText}
        onChange={(event) => setManifestText(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') importManifest();
        }}
        aria-label="Extension manifest JSON"
        placeholder='{"id":"my-feed","name":"My feed","version":"1.0.0","kind":"playlist-parser","match":{"hosts":["example.com"]},"playlist":{"format":"json"}}'
        className="min-h-16 rounded-md border bg-transparent p-2 text-xs"
      />
      {manifestErrors[0] ? (
        <p id="video-extension-manifest-error" className="text-xs text-destructive">
          {manifestErrors[0].message}
        </p>
      ) : null}
      <Button size="sm" variant="outline" onClick={importManifest}>
        <Plus /> Import extension
      </Button>
      <FormErrorSummary errors={resolveErrors} />
      <label htmlFor="video-extension-resolve-url" className="text-xs text-muted-foreground">
        Feed / playlist URL
        <RequiredMark />
      </label>
      <div className="flex gap-2">
        <Input
          id="video-extension-resolve-url"
          aria-required
          aria-invalid={resolveErrors[0] ? true : undefined}
          aria-describedby={resolveErrors[0] ? 'video-extension-resolve-url-error' : undefined}
          value={resolveUrl}
          onChange={(event) => setResolveUrl(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              requireField(
                'resolve',
                'video-extension-resolve-url',
                'Feed / playlist URL',
                resolveUrl,
              )
            )
              resolve.mutate({ url: resolveUrl.trim(), state });
          }}
          aria-label="URL to resolve with extensions"
          placeholder="Feed / playlist URL"
        />
        <Button
          size="sm"
          disabled={resolve.isPending}
          onClick={() => {
            if (
              requireField(
                'resolve',
                'video-extension-resolve-url',
                'Feed / playlist URL',
                resolveUrl,
              )
            )
              resolve.mutate({ url: resolveUrl.trim(), state });
          }}
        >
          Resolve
        </Button>
      </div>
      {resolveErrors[0] ? (
        <p id="video-extension-resolve-url-error" className="text-xs text-destructive">
          {resolveErrors[0].message}
        </p>
      ) : null}
      {resolve.data ? (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">{resolve.data.note}</p>
          {resolve.data.items.slice(0, 20).map((item) => (
            <Button
              variant="ghost"
              size="default"
              key={item.url}
              type="button"
              className="flex items-center gap-2 truncate rounded px-2 py-1 text-start text-sm hover:bg-accent"
              onClick={() => onPlayUrl(item.url)}
            >
              <Play className="size-3 shrink-0" /> {item.title}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="flex items-center gap-2 text-sm font-medium">
        <Smartphone className="size-4" /> Phone remote
      </div>
      {remote ? (
        <div className="flex flex-col gap-1">
          <p className="text-sm">
            Code <span className="font-mono font-semibold">{remote.code}</span>
          </p>
          {qr ? <img src={qr} alt="Remote pairing QR code" className="size-40 rounded" /> : null}
          <p className="break-all text-xs text-muted-foreground">
            {window.location.origin}
            {remote.path}
          </p>
          <p className="text-xs text-muted-foreground">
            Reachable where the Dockflow API is (tailnet/LAN). Transport commands only.
            {lastRemote ? ` Last command: ${lastRemote}.` : ''}
          </p>
          <Button size="sm" variant="outline" onClick={() => remoteRevoke.mutate()}>
            Revoke pairing
          </Button>
        </div>
      ) : (
        <Button size="sm" variant="outline" onClick={() => remoteCreate.mutate()}>
          Pair phone remote
        </Button>
      )}
      {catalogue.data ? (
        <details>
          <summary className="cursor-pointer text-xs text-muted-foreground">
            Control surfaces &amp; limits
          </summary>
          <ul className="mt-1 flex flex-col gap-1 text-xs text-muted-foreground">
            {catalogue.data.status.map((entry) => (
              <li key={entry.surface}>
                <span className="font-medium text-foreground">{entry.surface}:</span> {entry.status}
              </li>
            ))}
            <li>
              Commands: {catalogue.data.controlActions.map((action) => action.commandId).join(', ')}
            </li>
          </ul>
        </details>
      ) : null}
    </section>
  );
}
