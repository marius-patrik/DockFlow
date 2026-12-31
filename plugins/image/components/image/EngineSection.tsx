import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { HonestProgress } from '@dockflow/lib/components/ui/progress';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

function downloadBase64(name: string, dataBase64: string) {
  const bytes = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes as BlobPart]));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Slice 15 panel section: core engine, menus & shortcuts
 * (§27/§28/§29) — tile/mip engine report with deterministic checksum,
 * tile + mip preview rendering, operation journal with recovery,
 * background export queue with progress/cancel/download, the complete
 * menu command surface with search + honest status, and the default
 * shortcut set with macOS mapping and shell-conflict resolutions.
 * Everything server-side via image.* (auto-MCP). */
export function EngineSection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const client = getImageHost().useClient();
  const report = useQuery(trpc.image.engineReport.queryOptions({ id: doc.id }));
  const checksum = useQuery(trpc.image.documentChecksum.queryOptions({ id: doc.id }));
  const journal = useQuery(trpc.image.journal.queryOptions({ id: doc.id }));
  const jobs = useQuery(trpc.image.engineJobs.queryOptions({ id: doc.id }));
  const [menuQuery, setMenuQuery] = useState('');
  const [shortcutQuery, setShortcutQuery] = useState('');
  const [platform, setPlatform] = useState<'mac' | 'windows' | 'linux'>('windows');
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const menus = useQuery(
    trpc.image.menuCatalogue.queryOptions(menuQuery ? { query: menuQuery } : {}),
  );
  const shortcuts = useQuery(
    trpc.image.shortcutCatalogue.queryOptions({ query: shortcutQuery, platform }),
  );
  const refreshJobs = () => void jobs.refetch();
  const backgroundExport = useMutation(
    trpc.image.backgroundExport.mutationOptions({
      onSuccess: () => {
        setNote('Background export queued');
        refreshJobs();
        setTimeout(refreshJobs, 600);
      },
    }),
  );
  const cancelJob = useMutation(
    trpc.image.cancelEngineJob.mutationOptions({ onSuccess: refreshJobs }),
  );
  const recordJournal = useMutation(
    trpc.image.recordJournal.mutationOptions({
      onSuccess: () => void journal.refetch(),
    }),
  );

  const showTile = async () => {
    const tile = await client.image.renderTile.query({ id: doc.id, tx: 0, ty: 0 });
    setPreview(`data:image/png;base64,${tile.pngBase64}`);
    setNote(`Tile 0,0 ${tile.rect.width}×${tile.rect.height} · checksum ${tile.checksum}`);
  };
  const showMip = async (zoom: number) => {
    const mip = await client.image.renderMip.query({ id: doc.id, zoom });
    setPreview(`data:image/png;base64,${mip.pngBase64}`);
    if (mip.mip)
      setNote(`Mip level ${mip.mip.level} ${mip.mip.width}×${mip.mip.height} · ${mip.checksum}`);
  };
  const downloadJob = async (jobId: string) => {
    const found = await client.image.engineJobResult.query({ jobId });
    if (found.result) downloadBase64(found.result.name, found.result.dataBase64);
    else setNote(`Job ${found.job.status} — no result yet`);
  };

  const r = report.data;
  return (
    <details>
      <summary className="cursor-pointer font-medium">Engine, menus &amp; shortcuts</summary>
      <div className="mt-1 flex flex-col gap-2">
        {r && (
          <div className={rowCls}>
            <span>
              {r.engineVersion} · {r.canvas.width}×{r.canvas.height} (
              {r.canvas.format.toUpperCase()}, {r.canvas.megapixels} MP) · tiles {r.tiles.cols}×
              {r.tiles.rows} ({r.tiles.count}) · {r.mipLevels.length} mip levels ·{' '}
              {r.precision.representation} · non-destructive {r.nonDestructive.reEditableCount}/
              {r.nonDestructive.total} layers
            </span>
          </div>
        )}
        {checksum.data && (
          <div className={rowCls}>
            <span>
              Deterministic checksum <code>{checksum.data.checksum}</code>
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => recordJournal.mutate({ id: doc.id, operation: 'manual checkpoint' })}
            >
              Journal checkpoint
            </Button>
            {journal.data && (
              <span className={labelCls}>
                journal {journal.data.entries.length} entries · recovery{' '}
                {journal.data.recovery.recoverable
                  ? `to seq ${journal.data.recovery.restoreTo?.seq}`
                  : 'none'}
              </span>
            )}
          </div>
        )}
        <div className={rowCls}>
          <Button size="sm" variant="outline" onClick={() => void showTile()}>
            Render tile 0,0
          </Button>
          <Button size="sm" variant="outline" onClick={() => void showMip(0.25)}>
            Mip @25%
          </Button>
          <Button size="sm" variant="outline" onClick={() => void showMip(1)}>
            Mip @100%
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => backgroundExport.mutate({ id: doc.id, format: 'png' })}
          >
            Background export PNG
          </Button>
          <Button size="sm" variant="outline" onClick={refreshJobs}>
            Refresh jobs
          </Button>
        </div>
        {preview && (
          <img src={preview} alt="Tile or mip preview" className="max-w-full rounded border" />
        )}
        {note && <div className={labelCls}>{note}</div>}
        {jobs.data && jobs.data.jobs.length > 0 && (
          <div className="flex flex-col gap-1">
            {jobs.data.jobs.map((job) => (
              <div key={job.id} className={rowCls}>
                <span className="min-w-40 flex-1">
                  <HonestProgress
                    fraction={job.progress}
                    status={job.status}
                    stage={`${job.label} — ${job.status}`}
                  />
                  {job.resultBytes ? ` · ${job.resultBytes} B` : ''}
                  {job.error ? ` · ${job.error}` : ''}
                </span>
                {(job.status === 'queued' || job.status === 'running') && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => cancelJob.mutate({ jobId: job.id })}
                  >
                    Cancel
                  </Button>
                )}
                {job.status === 'done' && (
                  <Button size="sm" variant="outline" onClick={() => void downloadJob(job.id)}>
                    Download
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
        <div className={rowCls}>
          <span className={labelCls}>Menus</span>
          <Input
            className={inputCls}
            placeholder="Search commands…"
            aria-label="Search commands"
            value={menuQuery}
            onChange={(e) => setMenuQuery(e.target.value)}
          />
          {menus.data && (
            <span className={labelCls}>
              {menus.data.summary.available}/{menus.data.summary.total} available ·{' '}
              {menus.data.summary.statusOnly} status entries
            </span>
          )}
        </div>
        {menuQuery && menus.data && (
          <div className="flex max-h-40 flex-col gap-0.5 overflow-auto">
            {menus.data.matches.slice(0, 40).map((m) => (
              <div key={m.id} className={rowCls}>
                <span>
                  {m.menu} › {m.label}
                  {m.shortcut ? ` (${m.shortcut})` : ''} —{' '}
                  {m.status === 'available' ? m.backing : `status${m.note ? `: ${m.note}` : ''}`}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className={rowCls}>
          <span className={labelCls}>Shortcuts</span>
          <Input
            className={inputCls}
            placeholder="Search shortcuts…"
            aria-label="Search shortcuts"
            value={shortcutQuery}
            onChange={(e) => setShortcutQuery(e.target.value)}
          />
          <ChoiceSelect
            aria-label="Shortcut platform"
            className={inputCls}
            value={platform}
            onValueChange={(e) => setPlatform(e as typeof platform)}
          >
            <option value="windows">Windows/Linux</option>
            <option value="mac">macOS</option>
          </ChoiceSelect>
          {shortcuts.data && (
            <span className={labelCls}>
              {shortcuts.data.total} bindings · {shortcuts.data.conflicts.shellConflicts.length}{' '}
              shell conflicts (panel-scoped)
            </span>
          )}
        </div>
        {shortcutQuery && shortcuts.data && (
          <div className="flex max-h-40 flex-col gap-0.5 overflow-auto">
            {shortcuts.data.shortcuts.slice(0, 40).map((s) => (
              <div key={s.command} className={rowCls}>
                <span>
                  {s.group} › {s.label} — <code>{s.displayKeys}</code>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
