import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { NumericInput } from '@/components/numeric-input';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import i18n from '@/i18n';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { applyStackupPreset } from '@/lib/kicad/apply-stackup-preset';
import type { Board } from '@/lib/kicad/board';
import { type BoardDesignSetup, type LengthUnit, STACKUP_PRESETS } from '@/lib/kicad/board-setup';
import { boardStatistics } from '@/lib/kicad/board-statistics';
import { defaultNetClass } from '@/lib/kicad/default-net-class';
import { formatLength } from '@/lib/kicad/format-length';
import { parseLengthMm } from '@/lib/kicad/parse-length-mm';
import { resolveNetClass } from '@/lib/kicad/resolve-net-class';
import { stackupThicknessMm } from '@/lib/kicad/stackup-thickness-mm';
import { validateBoardDesignSetup } from '@/lib/kicad/validate-board-design-setup';
import { formatPercentPoints } from '@/lib/number-format/format-percent-points';
import { BoardAppearanceSection } from './BoardAppearanceSection';
import { CustomRulesSection } from './CustomRulesSection';
import { DesignRuleSettingsSection } from './DesignRuleSettingsSection';

/**
 * Board Setup sidebar section (slice 9): stackup presets, copper layer
 * count, units, global constraints and net classes — the same engine
 * `kicad.setup.*` exposes to agents, echoed locally for latency.
 */
export function BoardSetupSection({
  board,
  setup,
  onSetup,
  hidden = new Set<string>(),
  onHidden = () => {},
}: {
  board: Board;
  setup: BoardDesignSetup;
  onSetup: (setup: BoardDesignSetup) => void;
  hidden?: ReadonlySet<string>;
  onHidden?: (hidden: Set<string>) => void;
}) {
  const { t } = useTranslation();
  const [className, setClassName] = useState('');
  const [classSubmitted, setClassSubmitted] = useState(false);
  const [classPattern, setClassPattern] = useState('');
  const [classClearance, setClassClearance] = useState('0.5mm');
  const classErrors = classSubmitted
    ? validateRequiredText(
        [{ fieldId: 'kicad-class-name', label: 'Class name', value: className }],
        t('formFieldRequired'),
      )
    : [];
  const classNameError = classErrors[0]?.message;
  const submitAddClass = () => {
    setClassSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'kicad-class-name', label: 'Class name', value: className }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    let clearance = 0.5;
    try {
      clearance = parseLengthMm(classClearance, setup.units);
    } catch (error) {
      ignoreCaughtError(
        'parse net class clearance',
        error,
        'invalid clearance text leaves the board setup unchanged',
      );
      return;
    }
    onSetup({
      ...setup,
      netClasses: [
        ...setup.netClasses.filter((entry) => entry.name !== className.trim()),
        {
          ...defaultNetClass(className.trim()),
          clearance,
          priority: 10,
          patterns: classPattern.trim() ? [classPattern.trim()] : [],
        },
      ],
    });
    setClassName('');
    setClassPattern('');
    setClassSubmitted(false);
  };
  const problems = validateBoardDesignSetup(setup);
  const stats = boardStatistics(board);

  const constraintField = (
    label: string,
    key:
      | 'minClearance'
      | 'minTrackWidth'
      | 'minViaDiameter'
      | 'minViaDrill'
      | 'minAnnularRing'
      | 'copperToEdge'
      | 'holeToHole'
      | 'silkClearance'
      | 'minTextHeight'
      | 'minTextThickness',
  ) => (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <Input
        aria-label={label}
        className="h-7 w-24"
        defaultValue={formatLength(setup.constraints[key], setup.units)}
        key={`${key}-${setup.constraints[key]}-${setup.units}`}
        onBlur={(event) => {
          try {
            const mm = parseLengthMm(event.target.value, setup.units);
            onSetup({ ...setup, constraints: { ...setup.constraints, [key]: mm } });
          } catch {
            event.target.value = formatLength(setup.constraints[key], setup.units);
          }
        }}
      />
    </div>
  );

  return (
    <div className="border-t pt-2">
      <p className="text-xs font-medium text-muted-foreground">Board setup</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {STACKUP_PRESETS.map((preset) => (
          <Button
            key={preset.id}
            type="button"
            size="sm"
            variant={setup.copperLayers === preset.copperLayers ? 'secondary' : 'ghost'}
            onClick={() => onSetup(applyStackupPreset(setup, preset.id))}
          >
            {preset.name}
          </Button>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {setup.copperLayers} copper layers · {stackupThicknessMm(setup.stackup).toFixed(2)}mm ·{' '}
        {setup.stackup.copperFinish} · mask {setup.stackup.maskColour}
      </p>
      <label
        htmlFor="kicad-copper-layers"
        className="mt-1 flex items-center justify-between gap-2 text-xs"
      >
        <span>Copper layers (1–32)</span>
        <NumericInput
          id="kicad-copper-layers"
          className="h-7 w-24"
          min={1}
          max={32}
          step={1}
          value={setup.copperLayers}
          onChange={(copperLayers) => onSetup({ ...setup, copperLayers })}
        />
      </label>
      <label className="mt-1 flex items-center justify-between gap-2 text-xs">
        Units
        <select
          className="h-7 rounded-md border bg-transparent px-1 text-xs"
          value={setup.units}
          onChange={(event) => onSetup({ ...setup, units: event.target.value as LengthUnit })}
        >
          <option value="mm">mm</option>
          <option value="mil">mil</option>
          <option value="inch">inch</option>
        </select>
      </label>
      <div className="mt-1 flex flex-col gap-1">
        {constraintField('Min clearance', 'minClearance')}
        {constraintField('Min track width', 'minTrackWidth')}
        {constraintField('Min via diameter', 'minViaDiameter')}
        {constraintField('Min via drill', 'minViaDrill')}
        {constraintField('Min annular ring', 'minAnnularRing')}
        {constraintField('Copper to edge', 'copperToEdge')}
        {constraintField('Hole to hole', 'holeToHole')}
        {constraintField('Silk clearance', 'silkClearance')}
        {constraintField('Min text height', 'minTextHeight')}
        {constraintField('Min text thickness', 'minTextThickness')}
      </div>
      <p className="mt-2 text-xs font-medium text-muted-foreground">Net classes</p>
      {setup.netClasses.map((netClass) => (
        <div key={netClass.name} className="flex items-center gap-2 text-xs">
          <ColorPicker
            label={`${netClass.name} net class`}
            value={netClass.colour ?? '#888888'}
            onChange={(colour) =>
              onSetup({
                ...setup,
                netClasses: setup.netClasses.map((entry) =>
                  entry.name === netClass.name
                    ? { ...entry, colour: colour.slice(0, 7).toLowerCase() }
                    : entry,
                ),
              })
            }
          />
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            {netClass.name}: clearance {formatLength(netClass.clearance, setup.units)}, track{' '}
            {formatLength(netClass.trackWidth, setup.units)}
            {netClass.patterns.length > 0 ? ` · ${netClass.patterns.join(', ')}` : ''}
          </span>
          <label className="flex items-center gap-1 text-muted-foreground">
            Visible
            <input
              type="checkbox"
              checked={netClass.visible !== false}
              onChange={(event) =>
                onSetup({
                  ...setup,
                  netClasses: setup.netClasses.map((entry) =>
                    entry.name === netClass.name
                      ? { ...entry, visible: event.target.checked }
                      : entry,
                  ),
                })
              }
            />
          </label>
        </div>
      ))}
      {board.nets
        .filter((net) => net.id !== 0)
        .slice(0, 8)
        .map((net) => (
          <p key={net.id} className="text-xs text-muted-foreground">
            {net.name} → {resolveNetClass(setup, net.name).name}
          </p>
        ))}
      <div className="mt-1 flex flex-col gap-1">
        <FormErrorSummary errors={classErrors} />
        <label htmlFor="kicad-class-name" className="text-xs">
          Class name
          <RequiredMark />
        </label>
        <Input
          id="kicad-class-name"
          className="h-7"
          placeholder="Class name (e.g. HV)"
          aria-required
          aria-invalid={classNameError ? true : undefined}
          aria-describedby={classNameError ? 'kicad-class-name-error' : undefined}
          value={className}
          onChange={(event) => setClassName(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && submitAddClass()}
        />
        {classNameError ? (
          <p id="kicad-class-name-error" className="text-xs text-destructive">
            {classNameError}
          </p>
        ) : null}
        <Input
          className="h-7"
          placeholder="Net pattern (e.g. HV_*)"
          value={classPattern}
          onChange={(event) => setClassPattern(event.target.value)}
        />
        <div className="flex gap-1">
          <Input
            className="h-7"
            placeholder="Clearance"
            value={classClearance}
            onChange={(event) => setClassClearance(event.target.value)}
          />
          <Button type="button" size="sm" onClick={submitAddClass}>
            Add class
          </Button>
        </div>
      </div>
      <DesignRuleSettingsSection board={board} setup={setup} onSetup={onSetup} />
      <CustomRulesSection board={board} setup={setup} onSetup={onSetup} />
      <BoardAppearanceSection setup={setup} onSetup={onSetup} hidden={hidden} onHidden={onHidden} />
      {problems.map((problem) => (
        <p key={problem} className="mt-1 text-xs text-destructive">
          {problem}
        </p>
      ))}
      <p className="mt-2 text-xs text-muted-foreground">
        {stats.pads} pads · {stats.drillCount} drills ({stats.drillSizesMm.join('/')}mm) ·{' '}
        {stats.trackLengthMm.toFixed(1)}mm tracks ·{' '}
        {formatPercentPoints(stats.connectivityPercent, i18n.language, 0)} connected
        {stats.outlineAreaMm2 !== null ? ` · ${stats.outlineAreaMm2.toFixed(0)}mm²` : ''}
      </p>
    </div>
  );
}
