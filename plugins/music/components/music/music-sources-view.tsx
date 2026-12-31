import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { classifyIngestFiles } from '@dockflow/lib/classify-ingest-files';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { planChunkedUpload } from '@dockflow/lib/plan-chunked-upload';
import {
  LIBRARY_SOURCE_KINDS,
  type LibrarySourceKind,
} from '@dockflow/plugin-music/functions/music-library-sources';
import { useMutation, useQuery } from '@tanstack/react-query';
import { FolderInput, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getMusicHost } from '../music-host/get-music-host';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Library sources & ingestion (slice 39): source catalogue with
 * per-source counts, drag-and-drop classification + import through
 * the existing upload path, remote mirror config validation and
 * chunked-upload planning.
 */
export function MusicSourcesView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dropped, setDropped] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState<LibrarySourceKind>('subsonic');
  const [url, setUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [bucket, setBucket] = useState('');
  const [region, setRegion] = useState('');
  const [path, setPath] = useState('');

  const catalogue = useQuery(trpc.music.librarySourceCatalogue.queryOptions());
  const upload = useMutation(trpc.music.uploadToLibrary.mutationOptions());
  const validate = useMutation(trpc.music.validateRemoteSource.mutationOptions());
  const classified = classifyIngestFiles(dropped);
  const uploadPlan = planChunkedUpload({ sizeBytes: 50 * 1024 * 1024 });

  const importFiles = async (files: File[]) => {
    setDropped(files.map((file) => file.name));
    const audio = files.filter(
      (file) => classifyIngestFiles([file.name]).files[0]?.bucket === 'audio',
    );
    let imported = 0;
    for (const file of audio) {
      try {
        await upload.mutateAsync({ filename: file.name, base64: await fileToBase64(file) });
        imported += 1;
      } catch {
        // Per-file failures are reported in the summary count.
      }
    }
    setStatus(`${t('music.sourcesImported')}: ${imported}/${audio.length}`);
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div>
        <p className="flex items-center gap-2 text-sm font-medium">
          <FolderInput className="size-4" /> {t('music.sources')}
        </p>
        <p className="text-xs text-muted-foreground">{t('music.sourcesHint')}</p>
      </div>

      <fieldset
        aria-label={t('music.sourcesDrop')}
        className="rounded-lg border border-dashed p-4 text-center"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          fireAndForget('import dropped music files', importFiles([...event.dataTransfer.files]));
        }}
      >
        <Upload className="mx-auto size-5 text-muted-foreground" />
        <p className="mt-1 text-sm">{t('music.sourcesDrop')}</p>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="mt-2 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm hover:bg-muted"
          onClick={() => fileRef.current?.click()}
        >
          {t('music.sourcesChoose')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={(event) => void importFiles([...(event.target.files ?? [])])}
        />
        {dropped.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            {classified.counts.audio} {t('music.sourcesAudio')} · {classified.counts.playlist}{' '}
            {t('music.sourcesPlaylists')} · {classified.counts.artwork} {t('music.sourcesArtwork')}{' '}
            · {classified.counts.ignored} {t('music.sourcesIgnored')}
          </p>
        )}
        {status && <p className="mt-1 text-xs text-muted-foreground">{status}</p>}
        <p className="mt-1 text-xs text-muted-foreground">
          {t('music.sourcesUploadPlan')}: {uploadPlan.chunkCount} ×{' '}
          {Math.round(uploadPlan.chunkBytes / 1024 / 1024)} MB
        </p>
      </fieldset>

      <div className="grid gap-3 lg:grid-cols-2">
        {(catalogue.data?.sources ?? []).map((source) => (
          <section key={source.kind} className="min-w-0 rounded-lg border p-3">
            <p className="text-sm font-medium">{source.label}</p>
            <p className="text-xs text-muted-foreground">{source.note}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {source.status === 'ready' ? t('music.sourcesReady') : t('music.sourcesValidated')}
              {source.recursive && ` · ${t('music.sourcesRecursive')}`}
              {source.watch && ` · ${t('music.sourcesWatch')}`}
              {source.resumable && ` · ${t('music.sourcesResumable')}`}
              {source.mirror && ` · ${t('music.sourcesMirror')}`}
            </p>
          </section>
        ))}
      </div>
      {catalogue.data && (
        <p className="text-xs text-muted-foreground">
          {t('music.sourcesLibrary')}: {catalogue.data.totalTracks} {t('music.mixesTracks')} ·{' '}
          {Object.entries(catalogue.data.bySource)
            .map(([source, count]) => `${source}: ${count}`)
            .join(' · ')}
        </p>
      )}

      <section className="rounded-lg border p-3">
        <p className="text-sm font-medium">{t('music.sourcesRemote')}</p>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs">
            {t('music.sourcesKind')}
            <ChoiceSelect
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={kind}
              onValueChange={(event) => setKind(event as LibrarySourceKind)}
            >
              {LIBRARY_SOURCE_KINDS.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs">
            URL
            <Input
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://music.example.com"
              aria-label="Source address"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            {t('music.sourcesUsername')}
            <Input
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            {t('music.sourcesPassword')}
            <Input
              type="password"
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            {t('music.sourcesBucket')}
            <Input
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={bucket}
              onChange={(event) => setBucket(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            {t('music.sourcesRegion')}
            <Input
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={region}
              onChange={(event) => setRegion(event.target.value)}
              placeholder="eu-central-1"
              aria-label="eu-central-1"
            />
          </label>
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs">
            {t('music.sourcesPath')}
            <Input
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={path}
              onChange={(event) => setPath(event.target.value)}
            />
          </label>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm hover:bg-muted disabled:opacity-50"
            disabled={validate.isPending}
            onClick={() =>
              validate.mutate({
                kind,
                url: url || undefined,
                username: username || undefined,
                password: password || undefined,
                bucket: bucket || undefined,
                region: region || undefined,
                path: path || undefined,
              })
            }
          >
            {t('music.sourcesValidate')}
          </Button>
        </div>
        {validate.data && (
          <div className="mt-2 text-xs text-muted-foreground">
            <p>{validate.data.summary}</p>
            {validate.data.errors.map((error) => (
              <p key={error}>{error}</p>
            ))}
            {validate.data.endpoints.map((endpoint) => (
              <p key={endpoint} className="truncate">
                {endpoint}
              </p>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
