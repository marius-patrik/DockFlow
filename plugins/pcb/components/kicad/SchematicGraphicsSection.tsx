import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMemo, useState } from 'react';
import { downloadBoardFiles } from '../../functions/download-board-files';
import type { Schematic } from '../../functions/schematic';
import {
  applyGraphicOp,
  drawingSheetFrame,
  graphicHyperlinks,
  PAPER_SIZES_MM,
  plotSchematic,
  SCHEMATIC_TEXT_FONT_SIZE_MM,
  type SchematicGraphic,
} from '../../functions/schematic-graphics';
import { getPcbHost } from '../pcb-host/get-pcb-host';

interface Props {
  schematic: Schematic;
  onCommit: (label: string, schematic: Schematic) => void;
}
const inputClass = 'w-full rounded border bg-background px-1 py-0.5';
const uid = () => crypto.randomUUID();

/**
 * Graphics & page setup section (slice 32): add/edit/delete text, text
 * boxes, shapes, images and tables; page setup + title block; plot
 * download; hyperlinks open in the Dockflow Browser panel.
 */
export function SchematicGraphicsSection(props: Props) {
  const { schematic, onCommit } = props;
  const [text, setText] = useState('Note');
  const [format, setFormat] = useState<'svg' | 'pdf' | 'dxf' | 'hpgl' | 'ps'>('pdf');
  const [colour, setColour] = useState(true);
  const [scope, setScope] = useState<'sheet' | 'all'>('sheet');
  const [scale, setScale] = useState(1);
  const [notice, setNotice] = useState('');
  const frame = useMemo(() => drawingSheetFrame(schematic.pageSetup), [schematic.pageSetup]);
  const links = useMemo(() => graphicHyperlinks(schematic), [schematic]);
  const setup = schematic.pageSetup;

  const add = (graphic: SchematicGraphic, label: string) =>
    onCommit(label, applyGraphicOp(schematic, { type: 'add', graphic }));
  const base = { x: 50, y: 50 };
  const addKind = (kind: string) => {
    if (kind === 'text')
      add(
        { uuid: uid(), kind, text, ...base, fontSize: SCHEMATIC_TEXT_FONT_SIZE_MM },
        'Add schematic text',
      );
    else if (kind === 'text_box')
      add(
        {
          uuid: uid(),
          kind,
          text,
          ...base,
          width: 50,
          height: 20,
          fontSize: SCHEMATIC_TEXT_FONT_SIZE_MM,
        },
        'Add text box',
      );
    else if (kind === 'rectangle')
      add(
        { uuid: uid(), kind, ...base, width: 40, height: 25, stroke: { width: 0.2 } },
        'Add rectangle',
      );
    else if (kind === 'circle')
      add({ uuid: uid(), kind, ...base, radius: 12, stroke: { width: 0.2 } }, 'Add circle');
    else if (kind === 'polyline')
      add(
        {
          uuid: uid(),
          kind,
          points: [
            [50, 50],
            [90, 50],
            [90, 75],
          ],
          stroke: { width: 0.2 },
        },
        'Add graphic line',
      );
    else if (kind === 'arc')
      add(
        {
          uuid: uid(),
          kind,
          start: [50, 60],
          mid: [70, 40],
          end: [90, 60],
          stroke: { width: 0.2 },
        },
        'Add arc',
      );
    else if (kind === 'bezier')
      add(
        {
          uuid: uid(),
          kind,
          points: [
            [50, 60],
            [65, 35],
            [80, 85],
            [95, 60],
          ],
          stroke: { width: 0.2 },
        },
        'Add Bézier curve',
      );
    else if (kind === 'table')
      add(
        {
          uuid: uid(),
          kind,
          ...base,
          columnWidths: [30, 30],
          rowHeights: [8, 8],
          cells: [{ text: 'Pin' }, { text: 'Name' }, { text: '1' }, { text: text }],
          stroke: { width: 0.2 },
        },
        'Add schematic table',
      );
  };
  const addImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const img = new Image();
      img.onload = () =>
        add(
          {
            uuid: uid(),
            kind: 'image',
            ...base,
            scale: 1,
            widthPx: img.naturalWidth,
            heightPx: img.naturalHeight,
            opacity: 1,
            data: dataUrl.split(',')[1] ?? '',
          },
          'Place schematic image',
        );
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };
  const patchSetup = (patch: Partial<typeof setup>, label: string) =>
    onCommit(label, applyGraphicOp(schematic, { type: 'pageSetup', setup: patch }));

  return (
    <div className="flex flex-col gap-2 border-t pt-2 text-xs">
      <p className="font-medium">Graphics &amp; page setup</p>
      <label className="flex flex-col gap-0.5">
        Text / table cell
        <Input className={inputClass} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-1">
        {['text', 'text_box', 'rectangle', 'circle', 'polyline', 'arc', 'bezier', 'table'].map(
          (kind) => (
            <Button key={kind} size="sm" variant="outline" onClick={() => addKind(kind)}>
              + {kind.replace('_', ' ')}
            </Button>
          ),
        )}
        <label className="inline-flex cursor-pointer items-center rounded border px-2 py-1">
          + image
          <input
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) addImage(f);
            }}
          />
        </label>
      </div>
      <div className="max-h-44 overflow-y-auto rounded border p-1.5">
        {schematic.graphics.length === 0 && (
          <p className="text-muted-foreground">No graphics yet.</p>
        )}
        {schematic.graphics.map((g) => (
          <div key={g.uuid} className="flex items-center gap-1 py-0.5">
            <span className="min-w-0 flex-1 truncate">
              {g.kind}
              {'text' in g ? `: ${g.text}` : ''}
              {'x' in g ? ` @ ${g.x},${g.y}` : ''}
            </span>
            {'text' in g && (
              <Button
                variant="plain"
                size="none"
                type="button"
                className="underline"
                onClick={() =>
                  onCommit(
                    'Edit graphic text',
                    applyGraphicOp(schematic, { type: 'update', uuid: g.uuid, patch: { text } }),
                  )
                }
              >
                set text
              </Button>
            )}
            <Button
              variant="plain"
              size="none"
              type="button"
              className="underline"
              onClick={() =>
                onCommit(
                  'Move graphic',
                  applyGraphicOp(schematic, { type: 'move', uuid: g.uuid, dx: 2.54, dy: 0 }),
                )
              }
            >
              →
            </Button>
            <Button
              variant="destructive"
              size="default"
              type="button"
              className="underline text-destructive"
              onClick={() =>
                onCommit(
                  'Delete graphic',
                  applyGraphicOp(schematic, { type: 'delete', uuid: g.uuid }),
                )
              }
            >
              delete
            </Button>
          </div>
        ))}
      </div>
      {links.length > 0 && (
        <div className="flex flex-col gap-0.5">
          <p className="font-medium">Hyperlinks</p>
          {links.map((link) => (
            <Button
              variant="plain"
              size="none"
              key={`${link.uuid}-${link.href}`}
              type="button"
              className="truncate text-start underline"
              onClick={() => getPcbHost().openBrowserTab({ url: link.href })}
            >
              {link.text}: {link.href}
            </Button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-1">
        <label className="flex flex-col gap-0.5">
          Paper
          <ChoiceSelect
            className={inputClass}
            value={setup.paper}
            onValueChange={(e) => patchSetup({ paper: e }, 'Page setup paper')}
          >
            {Object.keys(PAPER_SIZES_MM).map((paper) => (
              <option key={paper}>{paper}</option>
            ))}
          </ChoiceSelect>
        </label>
        <div className="flex flex-col gap-0.5">
          Margins (mm)
          <NumericInput
            aria-label="Margins (mm)"
            className={inputClass}
            min={0}
            max={50}
            unit="mm"
            value={setup.marginsMm}
            onChange={(value) => patchSetup({ marginsMm: value }, 'Page setup margins')}
          />
        </div>
      </div>
      <label className="flex items-center gap-1.5">
        <Checkbox
          checked={setup.portrait}
          onCheckedChange={(e) => patchSetup({ portrait: e }, 'Page setup orientation')}
        />
        Portrait
      </label>
      {(['title', 'company', 'date', 'revision'] as const).map((field) => (
        <label key={field} className="flex flex-col gap-0.5 capitalize">
          {field}
          <Input
            className={inputClass}
            value={setup.titleBlock[field]}
            onChange={(e) =>
              patchSetup(
                { titleBlock: { ...setup.titleBlock, [field]: e.target.value } },
                'Title block',
              )
            }
          />
        </label>
      ))}
      <p className="text-muted-foreground" role="status">
        {frame.width}×{frame.height} mm · zones {frame.zonesX}×{frame.zonesY} · title block{' '}
        {Math.round(frame.titleBlock.width)}×{frame.titleBlock.height} mm
      </p>
      <div className="grid grid-cols-3 gap-1">
        <label className="flex flex-col gap-0.5">
          Plot
          <ChoiceSelect
            className={inputClass}
            value={format}
            onValueChange={(e) => setFormat(e as typeof format)}
          >
            {['pdf', 'svg', 'dxf', 'hpgl', 'ps'].map((f) => (
              <option key={f} value={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="flex flex-col gap-0.5">
          Sheets
          <ChoiceSelect
            className={inputClass}
            value={scope}
            onValueChange={(e) => setScope(e as typeof scope)}
          >
            <option value="sheet">This sheet</option>
            <option value="all">All sheets</option>
          </ChoiceSelect>
        </label>
        <div className="flex flex-col gap-0.5">
          Scale
          <NumericInput
            aria-label="Scale"
            className={inputClass}
            step={0.1}
            min={0.1}
            max={10}
            value={scale}
            onChange={setScale}
          />
        </div>
      </div>
      <label className="flex items-center gap-1.5">
        <Checkbox checked={colour} onCheckedChange={(e) => setColour(e)} />
        Colour (off = black &amp; white)
      </label>
      <Button
        size="sm"
        onClick={() => {
          const files = plotSchematic(schematic, { format, colour, scope, scale });
          downloadBoardFiles(files);
          setNotice(`Plotted ${files.length} file(s): ${files.map((f) => f.filename).join(', ')}`);
        }}
      >
        Plot schematic
      </Button>
      {notice && (
        <p className="text-muted-foreground" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
