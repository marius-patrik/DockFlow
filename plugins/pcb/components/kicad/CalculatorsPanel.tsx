import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type CalculatorSetups, parseCalculatorSetups } from '@/lib/kicad/calculator-setups';
import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import {
  attenuator,
  boardProperties,
  calculatorSummary,
  chipLandPattern,
  coax,
  coplanarWaveguide,
  electricalSpacing,
  eSeriesFinder,
  fixedRegulator,
  microstrip,
  rectangularWaveguide,
  reflection,
  regulatorDivider,
  resistorColourDecode,
  resistorColourEncode,
  rfConversions,
  stripline,
  trackWidth,
  twistedPair,
  viaProperties,
} from '@/lib/kicad/calculators';
import { readSyncedSetting } from '@/lib/profile-sync/read-synced-setting';
import { KICAD_CALCULATOR_SETUPS_KEY } from '@/lib/profile-sync/synced-setting-keys';
import { writeSyncedSetting } from '@/lib/profile-sync/write-synced-setting';
} from '@dockflow/plugin-pcb/functions/calculators';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
} from '../../functions/calculators';

type Field = { key: string; label: string; defaultValue: string };
type CalculatorDef = {
  id: string;
  title: string;
  fields: Field[];
  run: (values: Record<string, string>) => Record<string, unknown>;
};

const num = (values: Record<string, string>, key: string) => Number(values[key]);
const field = (key: string, label: string, defaultValue: number | string): Field => ({
  key,
  label,
  defaultValue: String(defaultValue),
});

const CALCULATORS: CalculatorDef[] = [
  {
    id: 'track-width',
    title: 'Track width (IPC-2221)',
    fields: [
      field('currentA', 'Current (A)', 1),
      field('temperatureRiseC', 'Temperature rise (°C)', 10),
      field('copperThicknessUm', 'Copper thickness (µm)', 35),
      field('layer', 'Layer (external/internal)', 'external'),
      field('lengthMm', 'Length (mm)', 100),
    ],
    run: (v) =>
      trackWidth({
        currentA: num(v, 'currentA'),
        temperatureRiseC: num(v, 'temperatureRiseC'),
        copperThicknessUm: num(v, 'copperThicknessUm'),
        layer: v.layer === 'internal' ? 'internal' : 'external',
        lengthMm: num(v, 'lengthMm'),
      }),
  },
  {
    id: 'via',
    title: 'Via',
    fields: [
      field('drillMm', 'Drill (mm)', 0.3),
      field('platingThicknessUm', 'Plating (µm)', 25),
      field('boardThicknessMm', 'Board thickness (mm)', 1.6),
    ],
    run: (v) =>
      viaProperties({
        drillMm: num(v, 'drillMm'),
        platingThicknessUm: num(v, 'platingThicknessUm'),
        boardThicknessMm: num(v, 'boardThicknessMm'),
      }),
  },
  {
    id: 'spacing',
    title: 'Electrical spacing (IPC-2221)',
    fields: [
      field('voltageV', 'Voltage (V)', 230),
      field('location', 'Location (internal/externalUncoated/externalCoated)', 'externalCoated'),
    ],
    run: (v) =>
      electricalSpacing({
        voltageV: num(v, 'voltageV'),
        location: (['internal', 'externalUncoated', 'externalCoated'].includes(v.location ?? '')
          ? v.location
          : 'externalCoated') as 'internal' | 'externalUncoated' | 'externalCoated',
      }),
  },
  {
    id: 'microstrip',
    title: 'Microstrip',
    fields: [
      field('widthMm', 'Width (mm)', 0.45),
      field('heightMm', 'Height (mm)', 0.2),
      field('dielectricConstant', 'εr', 4.4),
    ],
    run: (v) =>
      microstrip({
        widthMm: num(v, 'widthMm'),
        heightMm: num(v, 'heightMm'),
        dielectricConstant: num(v, 'dielectricConstant'),
      }),
  },
  {
    id: 'stripline',
    title: 'Stripline',
    fields: [
      field('widthMm', 'Width (mm)', 0.2),
      field('planeSpacingMm', 'Plane spacing (mm)', 0.4),
      field('dielectricConstant', 'εr', 4.4),
    ],
    run: (v) =>
      stripline({
        widthMm: num(v, 'widthMm'),
        planeSpacingMm: num(v, 'planeSpacingMm'),
        dielectricConstant: num(v, 'dielectricConstant'),
      }),
  },
  {
    id: 'coplanar',
    title: 'Coplanar waveguide',
    fields: [
      field('widthMm', 'Width (mm)', 0.4),
      field('gapMm', 'Gap (mm)', 0.2),
      field('heightMm', 'Height (mm)', 0.2),
      field('dielectricConstant', 'εr', 4.4),
      field('grounded', 'Grounded (yes/no)', 'yes'),
    ],
    run: (v) =>
      coplanarWaveguide({
        widthMm: num(v, 'widthMm'),
        gapMm: num(v, 'gapMm'),
        heightMm: num(v, 'heightMm'),
        dielectricConstant: num(v, 'dielectricConstant'),
        grounded: v.grounded === 'yes',
      }),
  },
  {
    id: 'twisted-pair',
    title: 'Twisted pair',
    fields: [
      field('wireDiameterMm', 'Wire diameter (mm)', 0.5),
      field('separationMm', 'Separation (mm)', 1.2),
      field('dielectricConstant', 'εr', 2.1),
    ],
    run: (v) =>
      twistedPair({
        wireDiameterMm: num(v, 'wireDiameterMm'),
        separationMm: num(v, 'separationMm'),
        dielectricConstant: num(v, 'dielectricConstant'),
      }),
  },
  {
    id: 'coax',
    title: 'Coax',
    fields: [
      field('innerDiameterMm', 'Inner diameter (mm)', 0.9),
      field('outerDiameterMm', 'Outer diameter (mm)', 2.95),
      field('dielectricConstant', 'εr', 2.25),
    ],
    run: (v) =>
      coax({
        innerDiameterMm: num(v, 'innerDiameterMm'),
        outerDiameterMm: num(v, 'outerDiameterMm'),
        dielectricConstant: num(v, 'dielectricConstant'),
      }),
  },
  {
    id: 'waveguide',
    title: 'Rectangular waveguide',
    fields: [
      field('broadWallMm', 'Broad wall (mm)', 22.86),
      field('narrowWallMm', 'Narrow wall (mm)', 10.16),
      field('frequencyGhz', 'Frequency (GHz)', 10),
    ],
    run: (v) =>
      rectangularWaveguide({
        broadWallMm: num(v, 'broadWallMm'),
        narrowWallMm: num(v, 'narrowWallMm'),
        frequencyGhz: num(v, 'frequencyGhz'),
      }),
  },
  {
    id: 'attenuator',
    title: 'Attenuator (Pi/T/bridged-T)',
    fields: [
      field('topology', 'Topology (pi/t/bridged-t)', 'pi'),
      field('attenuationDb', 'Attenuation (dB)', 6),
      field('impedanceOhm', 'Impedance (Ω)', 50),
    ],
    run: (v) =>
      attenuator({
        topology: (['pi', 't', 'bridged-t'].includes(v.topology ?? '') ? v.topology : 'pi') as
          | 'pi'
          | 't'
          | 'bridged-t',
        attenuationDb: num(v, 'attenuationDb'),
        impedanceOhm: num(v, 'impedanceOhm'),
      }),
  },
  {
    id: 'reflection',
    title: 'Reflection (VSWR / return loss)',
    fields: [field('vswr', 'VSWR', 1.5)],
    run: (v) => reflection({ vswr: num(v, 'vswr') }),
  },
  {
    id: 'regulator',
    title: 'Adjustable regulator divider (LM317/LDO)',
    fields: [
      field('referenceV', 'Reference (V)', 1.25),
      field('targetOutputV', 'Target output (V)', 5),
      field('r1Ohm', 'R1 (Ω)', 240),
    ],
    run: (v) =>
      regulatorDivider({
        referenceV: num(v, 'referenceV'),
        targetOutputV: num(v, 'targetOutputV'),
        r1Ohm: num(v, 'r1Ohm'),
      }),
  },
  {
    id: 'fixed-regulator',
    title: 'Fixed regulator (78xx/79xx)',
    fields: [
      field('part', 'Part', '7805'),
      field('inputV', 'Input (V)', 9),
      field('loadCurrentA', 'Load (A)', 0.5),
    ],
    run: (v) =>
      fixedRegulator({
        part: v.part ?? '7805',
        inputV: num(v, 'inputV'),
        loadCurrentA: num(v, 'loadCurrentA'),
      }),
  },
  {
    id: 'e-series',
    title: 'E-series resistor finder',
    fields: [field('targetOhm', 'Target (Ω)', 12345), field('series', 'Series', 'E24')],
    run: (v) => ({ ...eSeriesFinder({ targetOhm: num(v, 'targetOhm'), series: v.series }) }),
  },
  {
    id: 'colour-decode',
    title: 'Resistor colour code (decode)',
    fields: [field('bands', 'Bands (comma separated)', 'yellow,violet,red,gold')],
    run: (v) => resistorColourDecode((v.bands ?? '').split(',').map((band) => band.trim())),
  },
  {
    id: 'colour-encode',
    title: 'Resistor colour code (encode)',
    fields: [
      field('resistanceOhm', 'Resistance (Ω)', 4700),
      field('tolerancePercent', 'Tolerance (%)', 5),
    ],
    run: (v) => ({
      ...resistorColourEncode({
        resistanceOhm: num(v, 'resistanceOhm'),
        tolerancePercent: num(v, 'tolerancePercent'),
      }),
    }),
  },
  {
    id: 'rf',
    title: 'RF (wavelength, skin depth, dBm)',
    fields: [field('frequencyMhz', 'Frequency (MHz)', 2400), field('powerDbm', 'Power (dBm)', 20)],
    run: (v) =>
      rfConversions({ frequencyMhz: num(v, 'frequencyMhz'), powerDbm: num(v, 'powerDbm') }),
  },
  {
    id: 'board',
    title: 'Board (area, copper weight, annular ring, etch factor)',
    fields: [
      field('widthMm', 'Width (mm)', 100),
      field('heightMm', 'Height (mm)', 80),
      field('copperThicknessUm', 'Copper (µm)', 35),
      field('coveragePercent', 'Coverage (%)', 50),
      field('padDiameterMm', 'Pad diameter (mm)', 0.6),
      field('drillMm', 'Drill (mm)', 0.3),
      field('etchDepthUm', 'Etch depth (µm)', 35),
      field('etchUndercutUm', 'Etch undercut (µm)', 10),
    ],
    run: (v) =>
      boardProperties({
        widthMm: num(v, 'widthMm'),
        heightMm: num(v, 'heightMm'),
        copperThicknessUm: num(v, 'copperThicknessUm'),
        coveragePercent: num(v, 'coveragePercent'),
        padDiameterMm: num(v, 'padDiameterMm'),
        drillMm: num(v, 'drillMm'),
        etchDepthUm: num(v, 'etchDepthUm'),
        etchUndercutUm: num(v, 'etchUndercutUm'),
      }),
  },
  {
    id: 'land-pattern',
    title: 'Chip land pattern (IPC-7351)',
    fields: [
      field('bodyLengthMm', 'Body length (mm)', 1.6),
      field('bodyWidthMm', 'Body width (mm)', 0.8),
      field('terminalLengthMm', 'Terminal length (mm)', 0.4),
      field('density', 'Density (A/B/C)', 'B'),
    ],
    run: (v) =>
      chipLandPattern({
        bodyLengthMm: num(v, 'bodyLengthMm'),
        bodyWidthMm: num(v, 'bodyWidthMm'),
        terminalLengthMm: num(v, 'terminalLengthMm'),
        density: (['A', 'B', 'C'].includes(v.density ?? '') ? v.density : 'B') as 'A' | 'B' | 'C',
      }),
  },
];

type State = CalculatorSetups;

function defaultState(): State {
  return Object.fromEntries(
    CALCULATORS.map((calculator) => [
      calculator.id,
      Object.fromEntries(calculator.fields.map((f) => [f.key, f.defaultValue])),
    ]),
  );
}

/**
 * Calculators sub-editor (slice 4): every §8 calculator, setups synced
 * per account (Postgres settings record + local mirror), results
 * insertable as schematic/board text.
 * Computation echoes locally via the same pure lib the server exposes.
 */
export function CalculatorsPanel({
  accountKey,
  onInsertText,
}: {
  accountKey: string;
  onInsertText: (text: string) => void;
}) {
  const storageKey = `dockflow:kicad-calculators:${accountKey}`;
  const [activeId, setActiveId] = useState(CALCULATORS[0]?.id ?? '');
  const [state, setState] = useState<State>(() => ({
    ...defaultState(),
    ...readSyncedSetting(KICAD_CALCULATOR_SETUPS_KEY, storageKey, parseCalculatorSetups),
  }));
  useEffect(() => {
    writeSyncedSetting(KICAD_CALCULATOR_SETUPS_KEY, storageKey, state);
  }, [state, storageKey]);

  const active = CALCULATORS.find((calculator) => calculator.id === activeId) ?? CALCULATORS[0];
  const values = (active && state[active.id]) || {};
  const outcome = useMemo(() => {
    if (!active) return null;
    try {
      const result = active.run(values);
      return { result, summary: calculatorSummary(active.title, result), error: null };
    } catch (error) {
      return {
        result: null,
        summary: '',
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [active, values]);

  if (!active) return null;
  return (
    <div className="flex min-h-0 flex-1">
      <div
        className="w-64 shrink-0 overflow-y-auto border-e p-2"
        role="listbox"
        aria-label="Calculators"
      >
        {CALCULATORS.map((calculator) => (
          <Button
            variant="secondary"
            size="default"
            key={calculator.id}
            type="button"
            role="option"
            aria-selected={calculator.id === activeId}
            data-highlight-active={calculator.id === activeId || undefined}
            onClick={() => setActiveId(calculator.id)}
            className={`block w-full rounded-md px-2 py-1.5 text-start text-sm hover:bg-accent ${
              calculator.id === activeId ? 'font-medium' : ''
            }`}
          >
            {calculator.title}
          </Button>
        ))}
      </div>
      <div className="min-w-0 flex-1 overflow-y-auto p-4">
        <h2 className="text-base font-semibold">{active.title}</h2>
        <div className="mt-3 grid max-w-xl grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
          {active.fields.map((f) => (
            <label
              key={f.key}
              htmlFor={`calc-${active.id}-${f.key}`}
              className="flex flex-col gap-1 text-sm"
            >
              <span className="text-muted-foreground">{f.label}</span>
              <Input
                id={`calc-${active.id}-${f.key}`}
                value={values[f.key] ?? f.defaultValue}
                aria-label={f.label}
                onChange={(event) =>
                  setState((current) => ({
                    ...current,
                    [active.id]: { ...current[active.id], [f.key]: event.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
        {outcome?.error ? (
          <p className="mt-4 text-sm text-destructive">{outcome.error}</p>
        ) : (
          <div className="mt-4 max-w-xl">
            <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
              {Object.entries(outcome?.result ?? {}).map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="text-muted-foreground">{key}</dt>
                  <dd className="font-mono">
                    {Array.isArray(value)
                      ? value.join(', ')
                      : typeof value === 'number'
                        ? Number(value.toPrecision(6)).toString()
                        : String(value)}
                  </dd>
                </div>
              ))}
            </dl>
            <Button
              size="sm"
              variant="outline"
              className="mt-4"
              onClick={() => outcome && onInsertText(outcome.summary)}
            >
              Insert result as text
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
