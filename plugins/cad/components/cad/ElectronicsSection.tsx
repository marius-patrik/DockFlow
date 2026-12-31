import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput, OptionalNumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useMutation } from '@tanstack/react-query';
import { CircuitBoard, Download, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type { CadDesign, CadElectronicsLink } from '../../functions/cad-types';
import { ELECTRONICS_SCOPE } from '../../functions/electronics';
import { getCadHost } from '../cad-host/get-cad-host';

/**
 * Electronics integration sidebar section (Fusion parity §16):
 * import a .kicad_pcb as a linked board (components as bodies),
 * outline from sketch/body face, placement + keep-outs, enclosure
 * fit + wall clearance, pull outline back to Edge.Cuts, cooling
 * handoff to a thermal study, STEP/IDF exchange. Schematic/layout
 * editing stays in the PCB panel (scope stated in-product).
 */

const selectClass = 'h-7 w-full rounded-md border border-border bg-background px-1 text-xs';

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ElectronicsSection({
  design,
  designName,
  bbox,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  designName: string;
  bbox: { min: [number, number, number]; max: [number, number, number] } | null;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string | null) => void;
}) {
  const trpc = getCadHost().useCadApi();
  const importBoard = useMutation(trpc.cad.electronicsImportBoard.mutationOptions());
  const outline = useMutation(trpc.cad.electronicsOutline.mutationOptions());
  const fit = useMutation(trpc.cad.electronicsFit.mutationOptions());
  const pull = useMutation(trpc.cad.electronicsPullOutline.mutationOptions());
  const cooling = useMutation(trpc.cad.electronicsCooling.mutationOptions());
  const exchange = useMutation(trpc.cad.electronicsExchange.mutationOptions());
  const fileRef = useRef<HTMLInputElement>(null);
  const [boardText, setBoardText] = useState('');
  const [report, setReport] = useState('');
  const links = design.electronicsLinks ?? [];
  const [selectedId, setSelectedId] = useState('');
  const link = links.find((l) => l.id === selectedId) ?? links[0];

  const updateLink = (next: CadElectronicsLink) =>
    onChange({
      ...design,
      electronicsLinks: links.map((l) => (l.id === next.id ? next : l)),
    });

  const addLink = (next: CadElectronicsLink) => {
    onChange({ ...design, electronicsLinks: [...links, next] });
    setSelectedId(next.id);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <CircuitBoard className="size-3.5" /> Electronics (linked PCB)
      </div>
      <p className="text-caption leading-ui text-muted-foreground">{ELECTRONICS_SCOPE}</p>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => fileRef.current?.click()}
        >
          <Plus className="size-3" /> Import .kicad_pcb
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={async () => {
            try {
              const result = await outline.mutateAsync({ document: design, source: 'sketch' });
              addLink({
                id: `pcb-${Date.now().toString(36)}`,
                name: `${designName} board`,
                source: 'sketch',
                outline: result.outline,
                thicknessMm: 1.6,
                components: [],
                keepOuts: [],
                placement: { origin: [0, 0, 0], rotationDeg: 0 },
                enclosureClearanceMm: 1,
              });
            } catch (e) {
              onNotice(e instanceof Error ? e.message : 'Outline failed');
            }
          }}
        >
          Outline from sketch
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={!bbox}
          onClick={async () => {
            try {
              const result = await outline.mutateAsync({
                document: design,
                source: 'body-face',
                insetMm: 2,
              });
              addLink({
                id: `pcb-${Date.now().toString(36)}`,
                name: `${designName} board`,
                source: 'body-face',
                outline: result.outline,
                thicknessMm: 1.6,
                components: [],
                keepOuts: [],
                placement: { origin: [0, 0, 0], rotationDeg: 0 },
                enclosureClearanceMm: 1,
              });
            } catch (e) {
              onNotice(e instanceof Error ? e.message : 'Outline failed');
            }
          }}
        >
          Outline from body face
        </Button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".kicad_pcb"
        className="hidden"
        aria-label="Import KiCad board"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          try {
            const text = await file.text();
            setBoardText(text);
            const result = await importBoard.mutateAsync({
              name: file.name.replace(/\.kicad_pcb$/i, ''),
              boardText: text,
            });
            addLink(result.link as CadElectronicsLink);
            onNotice(null);
          } catch (e) {
            onNotice(e instanceof Error ? e.message : 'Board import failed');
          }
        }}
      />
      {links.length > 0 && (
        <ChoiceSelect
          className={selectClass}
          aria-label="Linked PCB"
          value={link?.id ?? ''}
          onValueChange={(event) => setSelectedId(event)}
        >
          {links.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name} · {l.components.length} components · {l.source}
            </option>
          ))}
        </ChoiceSelect>
      )}
      {link && (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1">
            {(['X', 'Y', 'Z'] as const).map((axis, i) => (
              <label
                key={axis}
                htmlFor={`cad-pcb-origin-${axis}`}
                className="text-caption text-muted-foreground"
              >
                Origin {axis}
                <NumericInput
                  id={`cad-pcb-origin-${axis}`}
                  aria-label={`Origin ${axis}`}
                  step={0.01}
                  className="h-7 text-xs"
                  value={link.placement.origin[i] ?? 0}
                  onChange={(value) => {
                    const origin = [...link.placement.origin] as [number, number, number];
                    origin[i] = value;
                    updateLink({ ...link, placement: { ...link.placement, origin } });
                  }}
                />
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1">
            <label htmlFor="cad-pcb-rotation" className="text-caption text-muted-foreground">
              Rotation °
              <NumericInput
                id="cad-pcb-rotation"
                aria-label="Rotation °"
                step={0.01}
                className="h-7 text-xs"
                value={link.placement.rotationDeg}
                onChange={(rotationDeg) =>
                  updateLink({ ...link, placement: { ...link.placement, rotationDeg } })
                }
              />
            </label>
            <label htmlFor="cad-pcb-clearance" className="text-caption text-muted-foreground">
              Wall clearance mm
              <NumericInput
                id="cad-pcb-clearance"
                aria-label="Wall clearance mm"
                step={0.01}
                className="h-7 text-xs"
                value={link.enclosureClearanceMm}
                onChange={(enclosureClearanceMm) => updateLink({ ...link, enclosureClearanceMm })}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() =>
                updateLink({
                  ...link,
                  keepOuts: [
                    ...link.keepOuts,
                    {
                      id: `ko-${Date.now().toString(36)}`,
                      name: `Keep-out ${link.keepOuts.length + 1}`,
                      kind: 'rect',
                      x: 0,
                      y: 0,
                      widthMm: 10,
                      heightMm: 10,
                      clearanceHeightMm: 5,
                      side: 'top',
                    },
                  ],
                })
              }
            >
              <Plus className="size-3" /> Keep-out
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs"
              onClick={async () => {
                try {
                  const result = await fit.mutateAsync({
                    document: design,
                    link,
                    enclosure: bbox ?? undefined,
                  });
                  const r = result.report;
                  setReport(
                    [
                      r.fits ? 'Fits enclosure ✓' : 'Does not fit ✗',
                      `board ${r.boardAreaMm2.toFixed(0)} mm² · ${r.componentCount} components · tallest ${r.tallestTopMm.toFixed(1)}/${r.tallestBottomMm.toFixed(1)} mm`,
                      r.minWallClearanceMm !== null
                        ? `min wall clearance ${r.minWallClearanceMm.toFixed(2)} mm`
                        : 'no enclosure bounds (kernel)',
                      ...r.wallViolations.map(
                        (v) => `wall: ${v.reference} ${v.clearanceMm.toFixed(2)} mm to ${v.axis}`,
                      ),
                      ...r.keepOutViolations.map((v) => `keep-out: ${v.reference} in ${v.keepOut}`),
                      ...r.outlineViolations.map(
                        (v) =>
                          `outline: ${v.reference} overhangs ${(-v.clearanceMm).toFixed(2)} mm`,
                      ),
                      r.stale ? 'link stale — re-import the board' : '',
                    ]
                      .filter(Boolean)
                      .join('\n'),
                  );
                } catch (e) {
                  onNotice(e instanceof Error ? e.message : 'Fit check failed');
                }
              }}
            >
              Enclosure fit check
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={async () => {
                const result = await pull.mutateAsync({ link, previousOutline: link.outline });
                download(`${link.name}-edge-cuts.json`, JSON.stringify(result, null, 2));
                setReport(
                  `Edge.Cuts pulled: area ${result.report.oldAreaMm2.toFixed(0)} → ${result.report.newAreaMm2.toFixed(0)} mm²`,
                );
              }}
            >
              Pull outline to board
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={async () => {
                const result = await cooling.mutateAsync({ link });
                onChange({
                  ...design,
                  simulationStudies: [
                    ...(design.simulationStudies ?? []).filter((s) => s.id !== result.study.id),
                    result.study as NonNullable<CadDesign['simulationStudies']>[number],
                  ],
                });
                setReport(
                  `Cooling study added: ${result.study.loads?.length ?? 0} heat sources (set power W per component)`,
                );
              }}
            >
              Cooling study
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={async () => {
                const result = await exchange.mutateAsync({
                  link,
                  boardText: boardText || undefined,
                });
                if (result.step) download(result.step.filename, result.step.content);
                for (const file of result.idf ?? []) download(file.filename, file.content);
                setReport(`${result.status}: ${result.note}`);
              }}
            >
              <Download className="size-3" /> STEP + IDF
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              aria-label="Remove PCB link"
              onClick={() =>
                onChange({ ...design, electronicsLinks: links.filter((l) => l.id !== link.id) })
              }
            >
              <Trash2 className="size-3" />
            </Button>
          </div>
          {link.components.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-auto">
              {link.components.slice(0, 50).map((component) => (
                <li key={component.reference} className="flex items-center gap-1 text-xs">
                  <span className="min-w-0 flex-1 truncate">
                    {component.reference} {component.value} · {component.bodyHeightMm.toFixed(1)} mm
                    · {component.side}
                  </span>
                  <OptionalNumericInput
                    id={`cad-component-power-${component.reference}`}
                    className="h-6 w-20 text-xs"
                    aria-label={`${component.reference} power watts`}
                    placeholder="W"
                    min={0}
                    max={10000}
                    step={0.1}
                    unit="W"
                    value={component.powerW ?? null}
                    onChange={(powerW) =>
                      updateLink({
                        ...link,
                        components: link.components.map((c) =>
                          c.reference === component.reference
                            ? { ...c, powerW: powerW ?? undefined }
                            : c,
                        ),
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          {report && (
            <pre className="whitespace-pre-wrap rounded-md bg-muted/50 px-2 py-1 text-caption">
              {report}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
