import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useMutation } from '@tanstack/react-query';
import { Download, Play } from 'lucide-react';
import { useState } from 'react';
import type { CadCamSetup, CadDesign } from '../../functions/cad-types';
import {
  ADDITIVE_MACHINES,
  CUTTING_PROCESSES,
  type CuttingProcess,
} from '../../functions/cam-additive';
import { getCadHost } from '../cad-host/get-cad-host';

/**
 * CAM additive / cutting / inspection sidebar section (Fusion parity
 * §13, slice 13): additive machine + orientation optimisation +
 * slicing + 3MF download, laser/plasma/waterjet cutting with kerf
 * compensation + sheet nesting, measured-point deviation + in-process
 * stock verification, and probe work-offset update. All computation
 * runs server-side via `cad.camAdditive/camCutting/camInspection/
 * camProbeOffset` (also MCP tools for agents).
 */

const selectClass = 'h-7 w-full rounded-md border border-border bg-background px-1 text-xs';

function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function CamAdvancedSection({
  design,
  setup,
  onNotice,
}: {
  design: CadDesign;
  setup: CadCamSetup | null;
  onNotice: (message: string | null) => void;
}) {
  const trpc = getCadHost().useCadApi();
  const additive = useMutation(trpc.cad.camAdditive.mutationOptions());
  const cutting = useMutation(trpc.cad.camCutting.mutationOptions());
  const inspection = useMutation(trpc.cad.camInspection.mutationOptions());
  const probeOffset = useMutation(trpc.cad.camProbeOffset.mutationOptions());

  const [machineId, setMachineId] = useState('fff-generic');
  const [shapeKind, setShapeKind] = useState<'box' | 'cylinder' | 'sphere' | 'heightfield'>(
    'sphere',
  );
  const [sizeMm, setSizeMm] = useState(40);
  const [layerHeight, setLayerHeight] = useState(0.2);
  const [build, setBuild] = useState<Awaited<ReturnType<typeof additive.mutateAsync>> | null>(null);

  const [process, setProcess] = useState<CuttingProcess>('laser');
  const [thickness, setThickness] = useState(2);
  const [profileWidth, setProfileWidth] = useState(120);
  const [profileHeight, setProfileHeight] = useState(80);
  const [nestQuantity, setNestQuantity] = useState(4);
  const [cut, setCut] = useState<Awaited<ReturnType<typeof cutting.mutateAsync>> | null>(null);

  const [tolerance, setTolerance] = useState(0.1);
  const [measuredZ, setMeasuredZ] = useState(20);
  const [inspect, setInspect] = useState<Awaited<ReturnType<typeof inspection.mutateAsync>> | null>(
    null,
  );
  const [probeDelta, setProbeDelta] = useState<[number, number, number]>([0.3, -0.2, 0.1]);
  const [offset, setOffset] = useState<Awaited<ReturnType<typeof probeOffset.mutateAsync>> | null>(
    null,
  );

  const numberField = (
    label: string,
    value: number,
    onValue: (value: number) => void,
    step = 0.01,
  ) => (
    <label className="block text-xs text-muted-foreground" htmlFor={`cam-adv-${label}`}>
      {label}
      <NumericInput
        id={`cam-adv-${label}`}
        aria-label={label}
        step={step}
        className="h-7 text-xs"
        value={value}
        onChange={onValue}
      />
    </label>
  );

  const run = async (action: () => Promise<void>) => {
    onNotice(null);
    try {
      await action();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'CAM advanced operation failed');
    }
  };

  return (
    <div className="space-y-2 border-t border-border pt-2">
      <div className="text-xs font-medium text-muted-foreground">
        Additive, cutting &amp; inspection
      </div>

      <div className="grid grid-cols-2 gap-1">
        <label className="block text-xs text-muted-foreground">
          Additive machine
          <ChoiceSelect
            className={selectClass}
            value={machineId}
            onValueChange={(event) => setMachineId(event)}
          >
            {ADDITIVE_MACHINES.map((machine) => (
              <option key={machine.id} value={machine.id}>
                {machine.name}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="block text-xs text-muted-foreground">
          Shape
          <ChoiceSelect
            className={selectClass}
            value={shapeKind}
            onValueChange={(event) => setShapeKind(event as typeof shapeKind)}
          >
            <option value="box">Box</option>
            <option value="cylinder">Cylinder</option>
            <option value="sphere">Sphere</option>
            <option value="heightfield">Heightfield dome</option>
          </ChoiceSelect>
        </label>
        {numberField('Size (mm)', sizeMm, setSizeMm)}
        {numberField('Layer height (mm)', layerHeight, setLayerHeight)}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void run(async () => {
              setBuild(
                await additive.mutateAsync({
                  machineId,
                  shape: {
                    kind: shapeKind,
                    sizeMm: [sizeMm, sizeMm, sizeMm],
                    surface:
                      shapeKind === 'heightfield'
                        ? { kind: 'dome', amplitudeMm: sizeMm, baseZMm: 0 }
                        : undefined,
                  },
                  layerHeightMm: layerHeight,
                }),
              );
            })
          }
        >
          <Play className="size-3" /> Orient &amp; slice
        </Button>
        {build && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const bytes = Uint8Array.from(atob(build.threeMfBase64), (c) => c.charCodeAt(0));
              downloadBlob('dockflow-build.3mf', new Blob([bytes], { type: 'model/3mf' }));
            }}
          >
            <Download className="size-3" /> 3MF
          </Button>
        )}
      </div>
      {build && (
        <div className="space-y-0.5 text-xs text-muted-foreground">
          <div>
            {build.orientation.label}: {build.layerCount} layers at {build.layerHeightMm}mm,{' '}
            {build.massGrams.toFixed(1)}g, ~{build.estimatedHours.toFixed(2)}h,{' '}
            {build.supportPillars.length} support pillars
          </div>
          {build.candidates.map((candidate) => (
            <div key={candidate.id}>
              {candidate.label}: height {candidate.buildHeightMm.toFixed(1)}mm, support{' '}
              {(candidate.supportVolumeMm3 / 1000).toFixed(2)}cm³
              {candidate.fitsBuildVolume ? '' : ' · does not fit'}
            </div>
          ))}
          {build.warnings.map((warning) => (
            <div key={warning} className="text-destructive">
              {warning}
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-1">
        <label className="block text-xs text-muted-foreground">
          Cutting process
          <ChoiceSelect
            className={selectClass}
            value={process}
            onValueChange={(event) => setProcess(event as CuttingProcess)}
          >
            {(Object.keys(CUTTING_PROCESSES) as CuttingProcess[]).map((entry) => (
              <option key={entry} value={entry}>
                {CUTTING_PROCESSES[entry].name}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        {numberField('Thickness (mm)', thickness, setThickness)}
        {numberField('Profile width (mm)', profileWidth, setProfileWidth)}
        {numberField('Profile height (mm)', profileHeight, setProfileHeight)}
        {numberField('Nest quantity', nestQuantity, setNestQuantity, 1)}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void run(async () => {
              setCut(
                await cutting.mutateAsync({
                  process,
                  materialId: setup?.materialId ?? 'aluminium-6061',
                  thicknessMm: thickness,
                  profiles: [
                    {
                      geometry: {
                        kind: 'rect',
                        x: 0,
                        y: 0,
                        width: profileWidth,
                        height: profileHeight,
                      },
                    },
                    {
                      geometry: {
                        kind: 'circle',
                        cx: profileWidth / 2,
                        cy: profileHeight / 2,
                        radius: Math.min(profileWidth, profileHeight) / 5,
                      },
                      hole: true,
                    },
                  ],
                  nesting: {
                    sheetWidthMm: 1000,
                    sheetHeightMm: 500,
                    spacingMm: 5,
                    marginMm: 10,
                    parts: [
                      {
                        id: 'flat-pattern',
                        name: 'Flat pattern',
                        widthMm: profileWidth,
                        heightMm: profileHeight,
                        quantity: Math.max(1, Math.round(nestQuantity)),
                      },
                    ],
                  },
                }),
              );
            })
          }
        >
          <Play className="size-3" /> Cut &amp; nest
        </Button>
        {cut && (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              downloadBlob('cutting.nc', new Blob([cut.cutting.gcode], { type: 'text/plain' }))
            }
          >
            <Download className="size-3" /> Cutting G-code
          </Button>
        )}
      </div>
      {cut && (
        <div className="text-xs text-muted-foreground">
          Kerf {cut.cutting.kerfMm.toFixed(2)}mm, {cut.cutting.speedMmMin}mm/min, cut length{' '}
          {cut.cutting.cutLengthMm.toFixed(0)}mm, {(cut.cutting.timeSeconds / 60).toFixed(2)}min
          {cut.nesting
            ? ` · nesting ${cut.nesting.placements.length} parts on ${cut.nesting.sheetsUsed} sheet(s), ${(cut.nesting.utilisation * 100).toFixed(0)}% utilisation`
            : ''}
        </div>
      )}

      <div className="grid grid-cols-2 gap-1">
        {numberField('Tolerance (mm)', tolerance, setTolerance)}
        {numberField('Measured centre Z (mm)', measuredZ, setMeasuredZ)}
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={!setup}
        onClick={() =>
          setup &&
          void run(async () => {
            setInspect(
              await inspection.mutateAsync({
                document: design,
                setupId: setup.id,
                surface: { kind: 'dome', amplitudeMm: 10, baseZMm: 10 },
                measuredPoints: [[0, 0, measuredZ]],
                toleranceMm: tolerance,
              }),
            );
          })
        }
      >
        <Play className="size-3" /> Inspect setup
      </Button>
      {inspect && (
        <div className="space-y-0.5 text-xs text-muted-foreground">
          {inspect.deviation && (
            <div>
              Deviation max {inspect.deviation.maxDeviationMm.toFixed(3)}mm, RMS{' '}
              {inspect.deviation.rmsDeviationMm.toFixed(3)}mm —{' '}
              {inspect.deviation.pass ? 'within tolerance' : 'out of tolerance'}
            </div>
          )}
          {inspect.stockVerification.map((entry) => (
            <div key={entry.operationId}>
              After {entry.name}: {(entry.completeFraction * 100).toFixed(0)}% complete, remaining{' '}
              {(entry.remainingVolumeMm3 / 1000).toFixed(2)}cm³, gouge{' '}
              {(entry.gougeVolumeMm3 / 1000).toFixed(2)}cm³
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-3 gap-1">
        {numberField('Probe ΔX', probeDelta[0], (v) =>
          setProbeDelta([v, probeDelta[1], probeDelta[2]]),
        )}
        {numberField('Probe ΔY', probeDelta[1], (v) =>
          setProbeDelta([probeDelta[0], v, probeDelta[2]]),
        )}
        {numberField('Probe ΔZ', probeDelta[2], (v) =>
          setProbeDelta([probeDelta[0], probeDelta[1], v]),
        )}
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          void run(async () => {
            setOffset(
              await probeOffset.mutateAsync({
                nominal: [
                  [-10, 0, 5],
                  [10, 0, 5],
                ],
                measured: [
                  [-10 + probeDelta[0], probeDelta[1], 5 + probeDelta[2]],
                  [10 + probeDelta[0], probeDelta[1], 5 + probeDelta[2]],
                ],
              }),
            );
          })
        }
      >
        <Play className="size-3" /> Probe work-offset update
      </Button>
      {offset && (
        <div className="text-xs text-muted-foreground">
          Offset Δ {offset.offsetDeltaMm.map((v) => v.toFixed(3)).join(', ')}mm, rotation{' '}
          {offset.rotationDeg.toFixed(3)}°, residual {offset.residualMm.toFixed(3)}mm
        </div>
      )}
    </div>
  );
}
