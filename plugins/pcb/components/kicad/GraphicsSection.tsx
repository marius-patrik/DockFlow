import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import type { Board, BoardGraphic } from '../../functions/board';
import {
  analyseOutline,
  BOARD_TEXT_FONT_SIZE_MM,
  BOARD_TEXTBOX_FONT_SIZE_MM,
  convertGraphicToOutline,
  createGraphic,
  dimensionGeometry,
  drillTable,
  GRAPHIC_LAYERS,
  outlineFromFootprint,
  stackupTable,
} from '../../functions/board-graphics';
import { getPcbHost } from '../pcb-host/get-pcb-host';

/**
 * Graphics sidebar section (slice 25): add shapes/text/textboxes/
 * dimensions/barcodes/tables/reference images on any layer, Edge.Cuts
 * outline readout + sources (DXF import, footprint courtyard, graphic
 * conversion), and board/drill origin editors. QR matrices come from
 * `kicad.graphics.add` (server-generated); everything else uses the same
 * engine agents reach through MCP.
 */
export function GraphicsSection({
  board,
  onChange,
}: {
  board: Board;
  onChange: (board: Board) => void;
}) {
  const trpc = getPcbHost().usePcbApi();
  const addRemote = useMutation(trpc.kicad.graphics.add.mutationOptions());
  const outlineDxf = useMutation(trpc.kicad.graphics.outlineFromDxf.mutationOptions());
  const uid = useId();
  const [layer, setLayer] = useState('F.SilkS');
  const [text, setText] = useState('REV A');
  const [dimensionKind, setDimensionKind] = useState('aligned');
  const [barcodeFormat, setBarcodeFormat] = useState('qr');
  const [message, setMessage] = useState('');
  const report = analyseOutline(board);
  const offset = (board.graphics.length % 8) * 4;
  const at: [number, number] = [10 + offset, 10 + offset];

  const add = (graphic: BoardGraphic) =>
    onChange({ ...board, graphics: [...board.graphics, graphic] });

  const addShape = (kind: string) => {
    const base = {
      layer,
      start: at,
      end: [at[0] + 20, at[1] + 12] as [number, number],
      width: 0.15,
    };
    if (kind === 'arc') add(createGraphic({ ...base, kind, mid: [at[0] + 10, at[1] - 6] }));
    else if (kind === 'polygon')
      add(
        createGraphic({
          ...base,
          kind,
          polygon: [at, [at[0] + 20, at[1]], [at[0] + 10, at[1] + 14]],
        }),
      );
    else if (kind === 'text')
      add(
        createGraphic({ ...base, kind, text, fontSize: BOARD_TEXT_FONT_SIZE_MM, thickness: 0.2 }),
      );
    else if (kind === 'textbox')
      add(createGraphic({ ...base, kind, text, fontSize: BOARD_TEXTBOX_FONT_SIZE_MM }));
    else add(createGraphic({ ...base, kind }));
    setMessage(`Added ${kind} on ${layer}`);
  };

  const addDimension = () => {
    const graphic = createGraphic({
      kind: 'dimension',
      layer: 'Dwgs.User',
      start: at,
      end: [at[0] + 30, at[1]],
      width: 0.15,
      text,
      dimension: {
        kind: dimensionKind,
        height: 6,
        units: 'mm',
        precision: 2,
        textPosition: 'middle',
        arrowLength: 1.5,
        ...(dimensionKind === 'angular' ? { third: [at[0], at[1] + 20] } : {}),
      },
    });
    add(graphic);
    setMessage(`Dimension: ${dimensionGeometry(graphic).text}`);
  };

  const addBarcode = async () => {
    try {
      const result = await addRemote.mutateAsync({
        board: board as never,
        graphic: {
          kind: 'barcode',
          layer,
          start: at,
          end: barcodeFormat === 'qr' ? [at[0] + 15, at[1] + 15] : [at[0] + 30, at[1] + 8],
          width: 0,
          barcode: { format: barcodeFormat, content: text || 'DOCKFLOW', showText: true },
        },
      });
      onChange({ ...board, graphics: result.board.graphics as BoardGraphic[] });
      setMessage(`Added ${barcodeFormat} barcode`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Barcode failed');
    }
  };

  const addTable = (kind: 'stackup' | 'drill') => {
    const rows =
      kind === 'drill'
        ? drillTable(board)
        : stackupTable(board.layers.map((entry) => ({ name: entry.name })));
    add(
      createGraphic({
        kind: 'table',
        layer: 'Dwgs.User',
        start: at,
        end: at,
        width: 0.15,
        table: { rows, columnWidths: (rows[0] ?? []).map(() => 25), rowHeight: 5 },
      }),
    );
    setMessage(`Added ${kind} table (${rows.length - 1} rows)`);
  };

  const onDxf = async (file: File) => {
    try {
      const result = await outlineDxf.mutateAsync({
        board: board as never,
        dxfText: await file.text(),
        replace: true,
      });
      onChange({ ...board, graphics: result.board.graphics as BoardGraphic[] });
      setMessage(result.report.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'DXF outline failed');
    }
  };

  const onImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      add(
        createGraphic({
          kind: 'image',
          layer: 'Dwgs.User',
          start: at,
          end: [at[0] + 40, at[1] + 30],
          width: 0,
          image: { dataUrl: String(reader.result ?? ''), opacity: 0.6 },
        }),
      );
      setMessage('Reference image added (placement guide, not plotted)');
    };
    reader.readAsDataURL(file);
  };

  const select = (
    label: string,
    value: string,
    options: string[],
    set: (value: string) => void,
  ) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <ChoiceSelect
        aria-label={label}
        className="h-7 rounded-md border bg-transparent px-1 text-xs"
        value={value}
        onValueChange={(event) => set(event)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );

  const origins = board.origins ?? {
    board: [0, 0] as [number, number],
    drill: [0, 0] as [number, number],
  };
  const originInput = (label: string, which: 'board' | 'drill', axis: 0 | 1) => (
    <div className="flex items-center gap-1 text-xs">
      <span>{label}</span>
      <NumericInput
        id={`${uid}-origin-${which}-${axis}`}
        aria-label={`${label} ${axis === 0 ? 'X' : 'Y'}`}
        className="h-7 w-16"
        step={0.01}
        value={origins[which][axis]}
        onChange={(value) => {
          const next = {
            board: [...origins.board] as [number, number],
            drill: [...origins.drill] as [number, number],
          };
          next[which][axis] = value;
          onChange({ ...board, origins: next });
        }}
      />
    </div>
  );

  return (
    <div className="space-y-2 border-t pt-2">
      <p className="text-xs font-medium">Graphics &amp; outline</p>
      {select('Layer', layer, GRAPHIC_LAYERS, setLayer)}
      <div className="flex flex-wrap gap-1">
        {['line', 'rect', 'circle', 'arc', 'polygon'].map((kind) => (
          <Button key={kind} size="sm" variant="outline" onClick={() => addShape(kind)}>
            {kind}
          </Button>
        ))}
      </div>
      <Input
        aria-label="Graphic text or barcode content"
        className="h-7"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => addShape('text')}>
          Text
        </Button>
        <Button size="sm" variant="outline" onClick={() => addShape('textbox')}>
          Text box
        </Button>
      </div>
      {select(
        'Dimension',
        dimensionKind,
        ['aligned', 'orthogonal', 'leader', 'radial', 'angular'],
        setDimensionKind,
      )}
      <Button size="sm" variant="outline" onClick={addDimension}>
        Add dimension
      </Button>
      {select('Barcode', barcodeFormat, ['qr', 'code39', 'ean13'], setBarcodeFormat)}
      <Button size="sm" variant="outline" onClick={() => void addBarcode()}>
        Add barcode
      </Button>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => addTable('stackup')}>
          Stackup table
        </Button>
        <Button size="sm" variant="outline" onClick={() => addTable('drill')}>
          Drill table
        </Button>
        <label className="text-xs">
          <span className="sr-only">Reference image</span>
          <input
            aria-label="Reference image"
            type="file"
            accept="image/*"
            className="w-36 text-xs"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onImage(file);
            }}
          />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">{report.message}</p>
      <div className="flex flex-wrap items-center gap-1">
        <label className="text-xs">
          <span className="sr-only">Outline from DXF</span>
          <input
            aria-label="Outline from DXF"
            type="file"
            accept=".dxf"
            className="w-36 text-xs"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onDxf(file);
            }}
          />
        </label>
        {board.footprints[0] ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const first = board.footprints[0] as Board['footprints'][number];
              onChange(outlineFromFootprint(board, first.uuid));
              setMessage(`Outline from ${first.reference} courtyard`);
            }}
          >
            Outline from footprint
          </Button>
        ) : null}
      </div>
      {board.graphics.length > 0 ? (
        <ul className="max-h-32 space-y-1 overflow-auto text-xs">
          {board.graphics.map((graphic) => (
            <li key={graphic.uuid} className="flex items-center justify-between gap-1">
              <span>
                {graphic.kind} · {graphic.layer}
                {graphic.text ? ` · ${graphic.text}` : ''}
              </span>
              <span className="flex gap-1">
                {graphic.layer !== 'Edge.Cuts' &&
                ['line', 'arc', 'circle', 'rect', 'polygon'].includes(graphic.kind) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onChange(convertGraphicToOutline(board, graphic.uuid))}
                  >
                    To outline
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    onChange({
                      ...board,
                      graphics: board.graphics.filter((g) => g.uuid !== graphic.uuid),
                    })
                  }
                >
                  Delete
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {originInput('Board origin', 'board', 0)}
        {originInput('Board origin', 'board', 1)}
        {originInput('Drill origin', 'drill', 0)}
        {originInput('Drill origin', 'drill', 1)}
      </div>
      {message ? <p className="text-xs text-muted-foreground">{message}</p> : null}
    </div>
  );
}
