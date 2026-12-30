import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Board } from '@/lib/kicad/board';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import { readZoneRefillPolicy } from '@/lib/kicad/read-zone-refill-policy';
import { refillZonesForHook } from '@/lib/kicad/refill-zones-for-hook';
import type { Schematic } from '@/lib/kicad/schematic';
import { useTRPC } from '@/lib/trpc';
import type { Board } from '../../functions/board';
import { downloadBoardFiles } from '../../functions/download-board-files';
import type { Schematic } from '../../functions/schematic';
import { getPcbHost } from '../pcb-host/get-pcb-host';

/**
 * Import/export sub-editor (slice 16, §10): foreign design import
 * (Eagle/EasyEDA/gEDA/PADS/Altium project/netlist/DXF/STEP/IDF/image)
 * with the conversion report shown verbatim, plus DXF/STEP/IDF/SVG
 * export of the current board + schematic.
 */
export function TransferPanel({
  board,
  schematic,
  onBoard,
  onSchematic,
}: {
  board: Board;
  schematic: Schematic;
  onBoard: (board: Board) => void;
  onSchematic: (schematic: Schematic) => void;
}) {
  const trpc = getPcbHost().usePcbApi();
  const eagleSchematic = useMutation(trpc.kicad.transfer.importEagleSchematic.mutationOptions());
  const eagleBoard = useMutation(trpc.kicad.transfer.importEagleBoard.mutationOptions());
  const eagleLibrary = useMutation(trpc.kicad.transfer.importEagleLibrary.mutationOptions());
  const easyEda = useMutation(trpc.kicad.transfer.importEasyEda.mutationOptions());
  const geda = useMutation(trpc.kicad.transfer.importGedaSchematic.mutationOptions());
  const pads = useMutation(trpc.kicad.transfer.importPadsBoard.mutationOptions());
  const altium = useMutation(trpc.kicad.transfer.importAltiumProject.mutationOptions());
  const netlist = useMutation(trpc.kicad.transfer.importNetlist.mutationOptions());
  const dxfImport = useMutation(trpc.kicad.transfer.importDxf.mutationOptions());
  const dxfExport = useMutation(trpc.kicad.transfer.exportDxf.mutationOptions());
  const stepExport = useMutation(trpc.kicad.transfer.exportStep.mutationOptions());
  const stepImport = useMutation(trpc.kicad.transfer.importStep.mutationOptions());
  const idfExport = useMutation(trpc.kicad.transfer.exportIdf.mutationOptions());
  const idfImport = useMutation(trpc.kicad.transfer.importIdf.mutationOptions());
  const svgExport = useMutation(trpc.kicad.transfer.exportSvg.mutationOptions());
  const imageImport = useMutation(trpc.kicad.transfer.importImage.mutationOptions());
  const refillZones = useMutation(trpc.kicad.zones.refill.mutationOptions());
  const [report, setReport] = useState('');
  const [status, setStatus] = useState('');
  const [netlistFormat, setNetlistFormat] = useState<'kicad' | 'cadstar' | 'orcadpcb2' | 'pads'>(
    'kicad',
  );
  const [dxfLayer, setDxfLayer] = useState('Edge.Cuts');
  const [imageWidth, setImageWidth] = useState('50');
  const fileRef = useRef<HTMLInputElement>(null);

  const show = (text: string, message: string) => {
    setReport(text);
    setStatus(message);
  };

  const importFile = async (file: File) => {
    const name = file.name.toLowerCase();
    try {
      if (/\.(png|jpe?g|gif|bmp)$/.test(name)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        const result = await imageImport.mutateAsync({
          base64: btoa(binary),
          widthMm: Number(imageWidth) || undefined,
        });
        onBoard({ ...board, graphics: [...board.graphics, ...result.graphics] });
        show(result.reportText, `Image placed at ${result.widthMm.toFixed(1)}mm wide`);
        return;
      }
      const text = await file.text();
      if (name.endsWith('.sch') && text.includes('<eagle')) {
        const result = await eagleSchematic.mutateAsync({ text });
        onSchematic(result.schematic as Schematic);
        show(result.reportText, 'Eagle schematic imported');
      } else if (name.endsWith('.sch')) {
        const result = await geda.mutateAsync({ text });
        onSchematic(result.schematic as Schematic);
        show(result.reportText, 'gEDA schematic imported');
      } else if (name.endsWith('.brd') && text.includes('<eagle')) {
        const result = await eagleBoard.mutateAsync({ text });
        onBoard(result.board as Board);
        show(result.reportText, 'Eagle board imported');
      } else if (name.endsWith('.lbr')) {
        const result = await eagleLibrary.mutateAsync({ text });
        onSchematic({
          ...schematic,
          embeddedSymbols: [
            ...schematic.embeddedSymbols.filter(
              (def) => !result.symbols.some((symbol) => symbol.libId === def.libId),
            ),
            ...result.symbols,
          ],
        });
        show(
          result.reportText,
          `${result.symbols.length} symbols embedded, ${result.footprints.length} footprints in report`,
        );
      } else if (name.endsWith('.json')) {
        const result = await easyEda.mutateAsync({ text });
        if (result.board) onBoard(result.board as Board);
        if (result.schematic) onSchematic(result.schematic as Schematic);
        show(result.reportText, 'EasyEDA design imported');
      } else if (name.endsWith('.asc')) {
        const result = await pads.mutateAsync({ text });
        onBoard(result.board as Board);
        show(result.reportText, 'PADS board imported');
      } else if (name.endsWith('.prjpcb')) {
        const result = await altium.mutateAsync({ text });
        show(result.reportText, `${result.documents.length} Altium documents inventoried`);
      } else if (name.endsWith('.dxf')) {
        const result = await dxfImport.mutateAsync({ text, layer: dxfLayer || undefined });
        onBoard({
          ...board,
          graphics: [...board.graphics, ...(result.board as Board).graphics],
        });
        show(result.reportText, 'DXF graphics added to board');
      } else if (name.endsWith('.step') || name.endsWith('.stp')) {
        const result = await stepImport.mutateAsync({ text });
        const imported = result.board as Board;
        onBoard({
          ...board,
          thickness: imported.thickness,
          graphics: [
            ...board.graphics.filter((graphic) => graphic.layer !== 'Edge.Cuts'),
            ...imported.graphics,
          ],
        });
        show(result.reportText, 'STEP outline applied as board edge');
      } else if (name.endsWith('.emn')) {
        const result = await idfImport.mutateAsync({ text });
        onBoard(result.board as Board);
        show(result.reportText, 'IDF board imported');
      } else if (/\.(net|netlist|txt)$/.test(name)) {
        const result = await netlist.mutateAsync({ board, text, format: netlistFormat });
        onBoard(result.board as Board);
        show(result.reportText, 'Netlist applied to board');
      } else {
        setStatus(
          'Unsupported file — expected Eagle .sch/.brd/.lbr, EasyEDA .json, gEDA .sch, PADS .asc, Altium .PrjPcb, .dxf, .step, .emn, netlist, or image. Binary Altium/Allegro needs an ASCII/netlist export.',
        );
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Import failed');
    }
  };

  const runExport = async (kind: 'dxf' | 'step' | 'idf' | 'svg') => {
    try {
      // Refill-on-export hook: fresh zone fill (policy permitting)
      // feeds the export and the live board; failure aborts below.
      const hooked = await refillZonesForHook(board, 'export', readZoneRefillPolicy(), (input) =>
        refillZones.mutateAsync({ board: input as never }),
      );
      const exportBoard = hooked.board;
      if (hooked.refilled) onBoard(exportBoard);
      if (kind === 'dxf') {
        downloadBoardFiles((await dxfExport.mutateAsync({ board: exportBoard })).files);
      } else if (kind === 'step') {
        downloadBoardFiles([(await stepExport.mutateAsync({ board: exportBoard })).file]);
      } else if (kind === 'idf') {
        downloadBoardFiles((await idfExport.mutateAsync({ board: exportBoard })).files);
      } else {
        downloadBoardFiles((await svgExport.mutateAsync({ board: exportBoard, schematic })).files);
      }
      setStatus(`${kind.toUpperCase()} exported`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Export failed');
    }
  };

  return (
    <div className="flex min-h-0 flex-1 gap-3 overflow-y-auto p-3">
      <div className="flex w-80 shrink-0 flex-col gap-3">
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Import foreign design</h3>
          <p className="text-xs text-muted-foreground">
            Eagle schematic/board/library, EasyEDA JSON, gEDA schematic, PADS ASCII, Altium project
            manifest, netlist, DXF graphics, STEP outline, IDF board, or a scaled image. Every
            import shows its conversion report.
          </p>
          <label className="text-xs text-muted-foreground">
            Netlist format
            <select
              className="mt-1 w-full rounded-md border bg-background px-2 py-1 text-sm"
              value={netlistFormat}
              onChange={(event) => setNetlistFormat(event.target.value as typeof netlistFormat)}
            >
              <option value="kicad">KiCad</option>
              <option value="cadstar">Cadstar</option>
              <option value="orcadpcb2">OrCAD PCB II</option>
              <option value="pads">PADS</option>
            </select>
          </label>
          <div className="text-xs text-muted-foreground">
            DXF target layer
            <Input
              aria-label="DXF target layer"
              value={dxfLayer}
              onChange={(event) => setDxfLayer(event.target.value)}
            />
          </div>
          <div className="text-xs text-muted-foreground">
            Image width (mm)
            <Input
              aria-label="Image width in millimetres"
              value={imageWidth}
              inputMode="decimal"
              onChange={(event) => setImageWidth(event.target.value)}
            />
          </div>
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            aria-label="Import file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importFile(file);
              event.target.value = '';
            }}
          />
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            Import file…
          </Button>
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Export</h3>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" onClick={() => void runExport('dxf')}>
              DXF layers
            </Button>
            <Button size="sm" variant="outline" onClick={() => void runExport('step')}>
              STEP board
            </Button>
            <Button size="sm" variant="outline" onClick={() => void runExport('idf')}>
              IDF (.emn/.emp)
            </Button>
            <Button size="sm" variant="outline" onClick={() => void runExport('svg')}>
              SVG docs
            </Button>
          </div>
          {status ? <p className="text-xs text-muted-foreground">{status}</p> : null}
        </section>
      </div>
      <section className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold">Conversion report</h3>
        <pre className="mt-2 overflow-auto rounded-md border bg-muted/40 p-3 text-xs whitespace-pre-wrap">
          {report || 'Import a file to see mapped, approximated and dropped items.'}
        </pre>
      </section>
    </div>
  );
}
