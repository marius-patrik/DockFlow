import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  colorReadout,
  displayChord,
  evaluateNumericExpression,
  inputConflicts,
  normalizeInput,
  searchBindings,
} from '../../functions/input';
import type { InputOperatorInput } from '../../functions/input-operators';
import type { BlenderSceneDocument } from '../../functions/scene-types';

/** Input section (slice 38, §20): keymap preset + binding search/
 * rebind, conflicts, input preferences, numeric-expression tester
 * and colour field. Edits run server-side through
 * blender.inputOperator. */
interface Props {
  document: BlenderSceneDocument;
  onOperator: (input: InputOperatorInput) => void;
}

const inputClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';
const selectClass = 'h-8 rounded-md border border-input bg-background px-1 text-xs';

export function InputProperties({ document, onOperator }: Props) {
  const { t } = useTranslation();
  const state = useMemo(() => normalizeInput(structuredClone(document)), [document]);
  const [query, setQuery] = useState('');
  const [expression, setExpression] = useState('2cm + sqrt(9)');
  const [rebind, setRebind] = useState<Record<string, string>>({});
  const conflicts = inputConflicts(state);
  const results = searchBindings(state, query).slice(0, 12);
  const color = colorReadout(state.eyedropperSample, state.gammaAwareDisplay);
  const prefs = state.preferences;
  let numericText = '';
  try {
    const result = evaluateNumericExpression(expression);
    numericText = `${result.value}${result.unit ? ` (${result.unit}→m/rad)` : ''}${result.isDriver ? ' · driver' : ''}`;
  } catch (error) {
    numericText = error instanceof Error ? error.message : 'error';
  }
  const togglePref = (key: string, value: boolean) =>
    onOperator({ operator: 'updatePreference', key, value: !value });

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">
        {t('blenderInput.title')} · {state.bindings.length} {t('blenderInput.bindings')} ·{' '}
        {conflicts.length} {t('blenderInput.conflicts')}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <ChoiceSelect
          className={selectClass}
          value={state.preset}
          aria-label={t('blenderInput.preset')}
          onValueChange={(event) => onOperator({ operator: 'setPreset', preset: event })}
        >
          <option value="blender">{t('blenderInput.presetBlender')}</option>
          <option value="industryCompatible">{t('blenderInput.presetIndustry')}</option>
        </ChoiceSelect>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'restoreDefaults' })}
        >
          {t('blenderInput.restoreDefaults')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'exportKeymap' })}
        >
          {t('blenderInput.exportKeymap')}
        </Button>
        <ChoiceSelect
          className={selectClass}
          value={prefs.spacebarAction}
          aria-label={t('blenderInput.spacebar')}
          onValueChange={(event) =>
            onOperator({
              operator: 'updatePreference',
              key: 'spacebarAction',
              value: event,
            })
          }
        >
          <option value="play">{t('blenderInput.spacebarPlay')}</option>
          <option value="tools">{t('blenderInput.spacebarTools')}</option>
          <option value="search">{t('blenderInput.spacebarSearch')}</option>
        </ChoiceSelect>
        <ChoiceSelect
          className={selectClass}
          value={prefs.selectMouse}
          aria-label={t('blenderInput.selectMouse')}
          onValueChange={(event) =>
            onOperator({
              operator: 'updatePreference',
              key: 'selectMouse',
              value: event,
            })
          }
        >
          <option value="left">{t('blenderInput.selectLeft')}</option>
          <option value="right">{t('blenderInput.selectRight')}</option>
        </ChoiceSelect>
      </div>
      <Input
        className={inputClass}
        value={query}
        placeholder={t('blenderInput.searchPlaceholder')}
        aria-label={t('blenderInput.search')}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="space-y-1">
        {results.map((binding) => (
          <div key={binding.id} className="flex flex-wrap items-center gap-1 text-xs">
            <span className="min-w-0 flex-1 truncate">
              {binding.label} · {binding.context} · {displayChord(binding.chord, prefs.shortcutOs)}
            </span>
            <Input
              className="h-7 w-24 rounded-md border border-input bg-background px-1 text-xs"
              value={rebind[binding.id] ?? binding.chord}
              aria-label={t('blenderInput.rebind')}
              onChange={(event) =>
                setRebind((current) => ({ ...current, [binding.id]: event.target.value }))
              }
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator({
                  operator: 'rebindBinding',
                  bindingId: binding.id,
                  chord: rebind[binding.id] ?? binding.chord,
                })
              }
            >
              {t('blenderInput.rebind')}
            </Button>
            <Button
              size="sm"
              variant={binding.enabled ? 'default' : 'outline'}
              onClick={() => onOperator({ operator: 'toggleBinding', bindingId: binding.id })}
            >
              {binding.enabled ? t('blenderInput.enabled') : t('blenderInput.disabled')}
            </Button>
          </div>
        ))}
      </div>
      {conflicts.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {conflicts
            .slice(0, 4)
            .map((conflict) => `${conflict.chord}: ${conflict.detail}`)
            .join(' · ')}
        </p>
      )}
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['numpadEmulation', prefs.numpadEmulation, 'numpadEmulation'],
            ['emulateThreeButtonMouse', prefs.emulateThreeButtonMouse, 'threeButtonMouse'],
            ['pieOnDrag', prefs.pieOnDrag, 'pieOnDrag'],
            ['tabletPressure', prefs.tabletPressure, 'tabletPressure'],
            ['tabletTilt', prefs.tabletTilt, 'tabletTilt'],
            ['touchOrbit', prefs.touchOrbit, 'touchOrbit'],
            ['tapSelect', prefs.tapSelect, 'tapSelect'],
            ['continuousGrab', prefs.continuousGrab, 'continuousGrab'],
          ] as const
        ).map(([key, value, label]) => (
          <Button
            key={key}
            size="sm"
            variant={value ? 'default' : 'outline'}
            onClick={() => togglePref(key, value)}
          >
            {t(`blenderInput.${label}`)}
          </Button>
        ))}
      </div>
      <div className="space-y-1">
        <Input
          className={inputClass}
          value={expression}
          aria-label={t('blenderInput.numericExpression')}
          onChange={(event) => setExpression(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          {t('blenderInput.numericExpression')}: {numericText}
        </p>
      </div>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-1">
          {state.palette.map((hex) => (
            <Button
              key={hex}
              size="sm"
              variant="outline"
              onClick={() => onOperator({ operator: 'eyedropperSample', color: hex })}
            >
              <span
                className="inline-block h-3 w-3 rounded-sm border border-border"
                style={{ backgroundColor: hex }}
              />
              {hex}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {t('blenderInput.colour')}: {color.hex} · HSV {color.hsv[0].toFixed(0)}°{' '}
          {(color.hsv[1] * 100).toFixed(0)}% {(color.hsv[2] * 100).toFixed(0)}% · HSL{' '}
          {color.hsl[0].toFixed(0)}° {(color.hsl[1] * 100).toFixed(0)}%{' '}
          {(color.hsl[2] * 100).toFixed(0)}%
        </p>
      </div>
    </div>
  );
}
