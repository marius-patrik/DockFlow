import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { colourPolicyMode, resolveMismatch, workingSpace } from '../../functions/image-colour';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type ProfileAction = 'use-embedded' | 'convert' | 'assign' | 'discard';
type Doc = ImageOutputs['get'];
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

async function fileBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Slice 23 panel section: import workflows (§38) — source catalogue,
 * drag-drop / place embedded+linked with transform and PDF/SVG
 * rasterise options, load files into stack, clipboard paste with
 * profile policy, URL import, video frames to layers, placed-layer
 * Replace Contents, and verify-all probes. Embedded profiles are
 * honoured under the per-mode colour policy; a mismatch the policy
 * asks about opens the profile dialog before placing/stacking.
 * All decode/transform work is server-side via image.* (auto-MCP);
 * the client only sends bytes. */
export function ImportSection({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  const trpc = getImageHost().useTrpc();
  const client = getImageHost().useClient();
  const colourPolicy = useQuery(trpc.image.colourPolicy.queryOptions());
  const saveColourPolicy = useMutation(trpc.image.saveColourPolicy.mutationOptions());
  const [pendingProfile, setPendingProfile] = useState<{
    kind: 'place' | 'stack' | 'replace';
    files: File[];
    layerId?: string | undefined;
    profileName: string | null;
    recognised: boolean;
  } | null>(null);
  const [rememberProfile, setRememberProfile] = useState(false);
  const trpc = getImageHost().useImageApi();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [linked, setLinked] = useState(false);
  const [scale, setScale] = useState('');
  const [dpi, setDpi] = useState('300');
  const [page, setPage] = useState('1');
  const [antiAlias, setAntiAlias] = useState(true);
  const [policy, setPolicy] = useState<'ask' | 'assume-working' | 'convert' | 'discard'>('ask');
  const [url, setUrl] = useState('');
  const catalogue = useQuery(
    trpc.image.importCatalogue.queryOptions(query ? { query } : undefined),
  );
  const verifyQuery = useQuery({ ...trpc.image.verifyImport.queryOptions(), enabled: false });
  const fail = (error: { message: string }) => setNote(error.message);
  const place = useMutation(
    trpc.image.placeImage.mutationOptions({
      onSuccess: () => {
        setNote('Placed as a smart object.');
        onDone();
      },
      onError: fail,
    }),
  );
  const replace = useMutation(
    trpc.image.replacePlacedContents.mutationOptions({
      onSuccess: () => {
        setNote('Contents replaced; transform kept.');
        onDone();
      },
      onError: fail,
    }),
  );
  const stack = useMutation(
    trpc.image.loadIntoStack.mutationOptions({
      onSuccess: (created) => {
        setNote(
          `Stack created as “${created.name}” (${created.layers.length} layers) — open it from the document list.`,
        );
        onDone();
      },
      onError: fail,
    }),
  );
  const paste = useMutation(
    trpc.image.pasteClipboardImage.mutationOptions({
      onSuccess: (result) => {
        setNote(result.decision.note);
        onDone();
      },
      onError: fail,
    }),
  );
  const fromUrl = useMutation(
    trpc.image.importImageFromUrl.mutationOptions({
      onSuccess: () => {
        setNote('Imported from URL and placed.');
        onDone();
      },
      onError: fail,
    }),
  );
  const frames = useMutation(
    trpc.image.videoFramesToLayers.mutationOptions({
      onSuccess: () => {
        setNote('Video frames added as layers.');
        onDone();
      },
      onError: fail,
    }),
  );

  const profileDialogNeeded = async (
    files: File[],
  ): Promise<{ profileName: string | null; recognised: boolean } | null> => {
    const policy = colourPolicy.data;
    if (!policy) return null;
    const target = doc.profile ?? 'srgb';
    for (const file of files) {
      const parsed = await client.image.parseProfile
        .query({ base64: await fileBase64(file) })
        .catch((error: unknown) => {
          reportCaughtError('image import profile parse', error);
          return null;
        });
      const profileName = parsed?.profile?.name ?? null;
      if (!profileName) {
        if (policy.askOnMissing) return { profileName: null, recognised: false };
        continue;
      }
      if (parsed?.recognisedSpaceId === target) continue;
      if (policy.exceptions[profileName] && policy.exceptions[profileName] !== 'ask') continue;
      const resolved = resolveMismatch(
        policy,
        colourPolicyMode(parsed?.profile?.colourSpace),
        profileName,
        workingSpace(target).name,
      );
      if (resolved.needsDialog)
        return { profileName, recognised: parsed?.recognisedSpaceId !== null };
    }
    return null;
  };
  const placeFiles = async (files: File[], profileAction?: ProfileAction) => {
    if (!profileAction) {
      const dialog = await profileDialogNeeded(files);
      if (dialog) {
        setPendingProfile({ kind: 'place', files, ...dialog });
        return;
      }
    }
    for (const file of files) {
      place.mutate({
        id: doc.id,
        name: file.name,
        dataBase64: await fileBase64(file),
        linked,
        sourceRef: linked ? file.name : undefined,
        transform: scale ? { scalePercent: Number(scale) } : undefined,
        rasterise: {
          dpi: Number(dpi) || 300,
          page: Number(page) || 1,
          antiAlias,
        },
        profileAction,
      });
    }
  };
  const stackFiles = async (files: File[], profileAction?: ProfileAction) => {
    if (!profileAction) {
      const dialog = await profileDialogNeeded(files);
      if (dialog) {
        setPendingProfile({ kind: 'stack', files, ...dialog });
        return;
      }
    }
    const loaded = await Promise.all(
      files.map(async (file) => ({ name: file.name, dataBase64: await fileBase64(file) })),
    );
    stack.mutate({ files: loaded, profileAction, workingSpace: doc.profile ?? 'srgb' });
  };
  const replaceFile = async (layerId: string, file: File, profileAction?: ProfileAction) => {
    if (!profileAction) {
      const dialog = await profileDialogNeeded([file]);
      if (dialog) {
        setPendingProfile({ kind: 'replace', files: [file], layerId, ...dialog });
        return;
      }
    }
    replace.mutate({
      id: doc.id,
      layerId,
      name: file.name,
      dataBase64: await fileBase64(file),
      profileAction,
    });
  };
  const pasteFromClipboard = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (!type) continue;
        const blob = await item.getType(type);
        paste.mutate({
          id: doc.id,
          dataBase64: await fileBase64(new File([blob], 'clipboard.png', { type })),
          policy,
        });
        return;
      }
      setNote('No image on the clipboard.');
    } catch (e) {
      setNote(`Clipboard read refused: ${(e as Error).message}`);
    }
  };
  const placedLayers = doc.layers.filter((layer) => layer.placed);

  return (
    <details>
      <summary className="cursor-pointer font-medium">Import &amp; place</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.sources} import sources ({catalogue.data.summary.available}{' '}
            available, {catalogue.data.summary.status} status) · scanner:{' '}
            {catalogue.data.scanner.wia}
          </div>
        )}
        <div className={rowCls}>
          <input
            aria-label="Search import sources"
            className={inputCls}
            placeholder="Search import…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `Verified ${r.data.passed}/${r.data.total} import workflows, ${r.data.failed} failed`,
                  );
              })
            }
          >
            Verify import
          </Button>
          {note && <span className="opacity-80">{note}</span>}
        </div>
        <div className="max-h-48 overflow-auto">
          {(catalogue.data?.sources ?? []).map((source) => (
            <div key={source.id} className={rowCls}>
              <span className="font-medium">{source.label}</span>
              {source.status === 'status' && <span className="opacity-60">status</span>}
              <span className="opacity-60">{source.detail}</span>
            </div>
          ))}
        </div>
        <div className="max-h-48 overflow-auto">
          {(verifyQuery.data?.results ?? []).map((result) => (
            <div key={result.id} className={rowCls}>
              <span className={result.pass ? 'text-success' : 'text-destructive'}>
                {result.pass ? '✓' : '✗'}
              </span>
              <span className="font-medium">{result.label}</span>
              <span className="opacity-60">{result.evidence}</span>
            </div>
          ))}
        </div>
        <label
          className="rounded border border-dashed p-2 text-xs opacity-80"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            fireAndForget('place dropped image files', placeFiles([...e.dataTransfer.files]));
          }}
        >
          Drop files here to place them as smart objects (fit to canvas unless a scale is set).
          <input
            aria-label="Drop or choose files to place"
            type="file"
            multiple
            className="sr-only"
            onChange={(e) => void placeFiles([...(e.target.files ?? [])])}
          />
        </label>
        <div className={rowCls}>
          <label className={rowCls}>
            Place
            <input
              aria-label="Place file"
              type="file"
              multiple
              className="text-xs"
              onChange={(e) => void placeFiles([...(e.target.files ?? [])])}
            />
          </label>
          <label className={rowCls}>
            <input type="checkbox" checked={linked} onChange={(e) => setLinked(e.target.checked)} />
            Linked
          </label>
          <input
            aria-label="Place scale percent"
            className={`${inputCls} w-20`}
            placeholder="Scale %"
            value={scale}
            onChange={(e) => setScale(e.target.value)}
          />
          <input
            aria-label="Rasterise dpi"
            className={`${inputCls} w-20`}
            placeholder="DPI"
            value={dpi}
            onChange={(e) => setDpi(e.target.value)}
          />
          <input
            aria-label="PDF page"
            className={`${inputCls} w-16`}
            placeholder="Page"
            value={page}
            onChange={(e) => setPage(e.target.value)}
          />
          <label className={rowCls}>
            <input
              type="checkbox"
              checked={antiAlias}
              onChange={(e) => setAntiAlias(e.target.checked)}
            />
            Anti-alias
          </label>
        </div>
        <div className={rowCls}>
          <label className={rowCls}>
            Load into stack
            <input
              aria-label="Load files into stack"
              type="file"
              multiple
              className="text-xs"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                fireAndForget('load image files into stack', stackFiles(files));
              }}
            />
          </label>
          <label className={rowCls}>
            Video frames
            <input
              aria-label="Video frames to layers"
              type="file"
              accept="video/*"
              className="text-xs"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file)
                  void fileBase64(file).then((dataBase64) =>
                    frames.mutate({ id: doc.id, name: file.name, dataBase64, fps: 1, count: 24 }),
                  );
              }}
            />
          </label>
        </div>
        <div className={rowCls}>
          <Button size="sm" variant="outline" onClick={() => void pasteFromClipboard()}>
            Paste from clipboard
          </Button>
          <select
            aria-label="Clipboard profile policy"
            className="bg-transparent text-xs"
            value={policy}
            onChange={(e) => setPolicy(e.target.value as typeof policy)}
          >
            <option value="ask">Ask on profile mismatch</option>
            <option value="assume-working">Assume working profile</option>
            <option value="convert">Convert to working</option>
            <option value="discard">Discard embedded profile</option>
          </select>
          <input
            aria-label="Import URL"
            className={`${inputCls} w-56`}
            placeholder="https://…/image.png"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => url && fromUrl.mutate({ id: doc.id, url, linked })}
          >
            Import URL
          </Button>
        </div>
        {pendingProfile && (
          <div className={rowCls} role="dialog" aria-label="Embedded profile mismatch">
            <span>
              {pendingProfile.profileName
                ? `${pendingProfile.files[0]?.name ?? 'File'} embeds ${pendingProfile.profileName}; document space is ${doc.profile ?? 'srgb'}.`
                : `${pendingProfile.files[0]?.name ?? 'File'} has no embedded profile; document space is ${doc.profile ?? 'srgb'}.`}
            </span>
            {(
              [
                ['use-embedded', 'Use embedded'],
                ['convert', 'Convert to document'],
                ['assign', 'Assign document'],
                ['discard', 'Discard profile'],
              ] as [ProfileAction, string][]
            ).map(([action, label]) => (
              <Button
                key={action}
                size="sm"
                variant="outline"
                disabled={
                  (action === 'convert' && !pendingProfile.recognised) ||
                  (!pendingProfile.profileName &&
                    (action === 'convert' || action === 'use-embedded'))
                }
                onClick={() => {
                  const pending = pendingProfile;
                  if (rememberProfile && pending.profileName && colourPolicy.data)
                    saveColourPolicy.mutate({
                      policy: {
                        ...colourPolicy.data,
                        exceptions: {
                          ...colourPolicy.data.exceptions,
                          [pending.profileName]: action,
                        },
                      },
                    });
                  setPendingProfile(null);
                  if (pending.kind === 'place') void placeFiles(pending.files, action);
                  else if (pending.kind === 'stack') void stackFiles(pending.files, action);
                  else if (pending.layerId && pending.files[0])
                    void replaceFile(pending.layerId, pending.files[0], action);
                }}
              >
                {label}
              </Button>
            ))}
            <label className={rowCls}>
              <input
                type="checkbox"
                checked={rememberProfile}
                onChange={(e) => setRememberProfile(e.target.checked)}
              />
              Remember for this profile
            </label>
            <Button size="sm" variant="outline" onClick={() => setPendingProfile(null)}>
              Cancel
            </Button>
          </div>
        )}
        <div className="text-xs font-medium">Placed smart objects ({placedLayers.length})</div>
        {placedLayers.map((layer) => (
          <div key={layer.id} className={rowCls}>
            <span className="font-medium">{layer.name}</span>
            <span className="opacity-60">
              {layer.placed?.linked ? 'linked' : 'embedded'} · {layer.placed?.sourceName} ·{' '}
              {layer.placed?.sourceWidth}×{layer.placed?.sourceHeight} → {layer.placed?.rect.width}×
              {layer.placed?.rect.height} @ {layer.placed?.rect.x},{layer.placed?.rect.y}
            </span>
            <label className={rowCls}>
              Replace contents
              <input
                aria-label={`Replace contents of ${layer.name}`}
                type="file"
                className="text-xs"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void replaceFile(layer.id, file);
                }}
              />
            </label>
          </div>
        ))}
      </div>
    </details>
  );
}
