import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Board } from '@/lib/kicad/board';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import { boardFingerprint, preflight } from '@/lib/kicad/manufacturing';
import { BUILTIN_JOBS, FAB_PRESETS, type FabPresetId } from '@/lib/kicad/manufacturing-outputs';
import { assemblyDrawing } from '@/lib/kicad/manufacturing-plots';
import { readZoneRefillPolicy } from '@/lib/kicad/read-zone-refill-policy';
import { refillZonesForHook } from '@/lib/kicad/refill-zones-for-hook';
import type { Schematic } from '@/lib/kicad/schematic';
import { useTRPC } from '@/lib/trpc';
import type { Board } from '../../functions/board';
import { downloadBoardFiles } from '../../functions/download-board-files';
import { boardFingerprint, preflight } from '../../functions/manufacturing';
import { BUILTIN_JOBS, FAB_PRESETS, type FabPresetId } from '../../functions/manufacturing-outputs';
import { assemblyDrawing } from '../../functions/manufacturing-plots';
import type { Schematic } from '../../functions/schematic';
import { getPcbHost } from '../pcb-host/get-pcb-host';

function downloadZip(zip: { filename: string; base64: string }) {
  const bytes = Uint8Array.from(atob(zip.base64), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = zip.filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * Manufacturing outputs sub-editor (slice 15): fab preset packs, named
 * job sets run in one click with zip packaging, preflight with stale
 * detection against the last plotted fingerprint, assembly drawing
 * preview, and variant DNP filtering.
 */
export function OutputsPanel({
  board,
  schematic,
  onBoardChange,
}: {
  board: Board;
  schematic: Schematic;
  onBoardChange: (board: Board) => void;
}) {
  const trpc = useTRPC();
export function OutputsPanel({ board, schematic }: { board: Board; schematic: Schematic }) {
  const trpc = getPcbHost().usePcbApi();
  const runJob = useMutation(trpc.kicad.output.runJob.mutationOptions());
  const fabBundle = useMutation(trpc.kicad.output.fabBundle.mutationOptions());
  const variantBundle = useMutation(trpc.kicad.output.variantBundle.mutationOptions());
  const refillZones = useMutation(trpc.kicad.zones.refill.mutationOptions());
  const [preset, setPreset] = useState<FabPresetId>('jlcpcb');
  const [variant, setVariant] = useState('default');
  const [dnpText, setDnpText] = useState('');
  const [lastPlotted, setLastPlotted] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState('');
  const dnpReferences = useMemo(
    () =>
      dnpText
        .split(/[,\s]+/)
        .map((ref) => ref.trim())
        .filter(Boolean),
    [dnpText],
  );
  const report = useMemo(() => preflight(board, lastPlotted), [board, lastPlotted]);
  const preview = useMemo(
    () => assemblyDrawing(board, 'top', 'svg', dnpReferences).content,
    [board, dnpReferences],
  );

  // Refill-on-export hook shared by every output below: fresh zone
  // fill (policy permitting) feeds the output and the live board; a
  // refill failure aborts instead of plotting stale copper.
  const boardForExport = async (): Promise<Board | null> => {
    try {
      const result = await refillZonesForHook(board, 'export', readZoneRefillPolicy(), (input) =>
        refillZones.mutateAsync({ board: input as never }),
      );
      if (result.refilled) onBoardChange(result.board);
      return result.board;
    } catch (error) {
      setStatus(
        `Export aborted: zone refill failed (${error instanceof Error ? error.message : 'unknown error'})`,
      );
      return null;
    }
  };

  const run = async (job: (typeof BUILTIN_JOBS)[number]) => {
    const exportBoard = await boardForExport();
    if (!exportBoard) return;
    setStatus(`Running ${job.name}…`);
    const result = await runJob.mutateAsync({
      board: exportBoard,
      schematic,
      projectName: 'dockflow',
      job: { ...job, preset: job.preset ?? preset },
      variant,
      dnpReferences,
    });
    downloadZip(result.zip);
    setLastPlotted(result.fingerprint);
    setStatus(
      `${job.name}: ${result.files.length} files, fingerprint ${result.fingerprint}, preflight ${result.preflight.ok ? 'clean' : 'has issues'}`,
    );
  };

  return (
    <div className="flex min-h-0 flex-1 gap-3 overflow-y-auto p-3">
      <div className="flex w-80 shrink-0 flex-col gap-3">
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Preflight</h3>
          <p className="text-xs text-muted-foreground">
            Board fingerprint {boardFingerprint(board)}
            {report.stale ? ' — outputs stale, re-run a job' : ''}
          </p>
          {report.checks.map((check) => (
            <p key={check.name} className={check.ok ? 'text-xs' : 'text-xs text-destructive'}>
              {check.ok ? '✓' : '✗'} {check.name}: {check.detail}
            </p>
          ))}
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Fab preset</h3>
          <div className="flex flex-wrap gap-1">
            {FAB_PRESETS.map((entry) => (
              <Button
                key={entry.id}
                size="sm"
                variant={preset === entry.id ? 'default' : 'outline'}
                onClick={() => setPreset(entry.id)}
              >
                {entry.name}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {FAB_PRESETS.find((entry) => entry.id === preset)?.description}
          </p>
          <Button
            size="sm"
            onClick={async () => {
              const exportBoard = await boardForExport();
              if (!exportBoard) return;
              const result = await fabBundle.mutateAsync({
                board: exportBoard,
                projectName: 'dockflow',
                preset,
              });
              downloadZip(result.zip);
              setLastPlotted(boardFingerprint(exportBoard));
              setStatus(`Fab bundle (${preset}): ${result.files.length} files`);
            }}
          >
            Download fab bundle (.zip)
          </Button>
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Job sets</h3>
          {BUILTIN_JOBS.map((job) => (
            <Button key={job.name} size="sm" variant="outline" onClick={() => void run(job)}>
              Run {job.name}
            </Button>
          ))}
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Variant</h3>
          <Input
            value={variant}
            onChange={(event) => setVariant(event.target.value)}
            aria-label="Variant name"
            placeholder="Variant name"
          />
          <Input
            value={dnpText}
            onChange={(event) => setDnpText(event.target.value)}
            aria-label="DNP references"
            placeholder="DNP references (e.g. R3, C7)"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const exportBoard = await boardForExport();
              if (!exportBoard) return;
              const result = await variantBundle.mutateAsync({
                board: exportBoard,
                schematic,
                variant: variant || 'default',
                dnpReferences,
              });
              downloadZip(result.zip);
              setStatus(`Variant ${variant}: ${result.files.length} files`);
            }}
          >
            Download variant bundle (.zip)
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const exportBoard = await boardForExport();
              if (exportBoard) {
                downloadBoardFiles([assemblyDrawing(exportBoard, 'bottom', 'svg', dnpReferences)]);
              }
            }}
          >
            Download bottom assembly drawing
          </Button>
        </section>
        {status && <p className="text-xs text-muted-foreground">{status}</p>}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="mb-2 text-sm font-semibold">Assembly drawing — top</h3>
        <div className="rounded-md border bg-white p-2">
          <img
            alt="Assembly drawing — top"
            draggable={false}
            className="h-auto w-full"
            src={`data:image/svg+xml;utf8,${encodeURIComponent(preview)}`}
          />
        </div>
      </div>
    </div>
  );
}
