import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { NumericInput } from '@/components/numeric-input';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { addStackupCopperLayer } from '@/lib/kicad/add-stackup-copper-layer';
import { applyBoardTheme } from '@/lib/kicad/apply-board-theme';
import { applyLayerPreset } from '@/lib/kicad/apply-layer-preset';
import {
  BOARD_THEMES,
  COPPER_FINISHES,
  GRID_PRESETS,
  MASK_COLOURS,
  SILK_COLOURS,
} from '@/lib/kicad/board-appearance';
import { boardLayersForSetup } from '@/lib/kicad/board-layers-for-setup';
import {
  type BoardDesignSetup,
  type CopperLayerType,
  TECHNICAL_LAYERS,
} from '@/lib/kicad/board-setup';
import { builtinLayerPresets } from '@/lib/kicad/builtin-layer-presets';
import { copperLayerNames } from '@/lib/kicad/copper-layer-names';
import { downloadBoardFiles as downloadFiles } from '@/lib/kicad/download-board-files';
import { exportBoardTheme } from '@/lib/kicad/export-board-theme';
import { normalizeAppearance } from '@/lib/kicad/normalize-appearance';
import { normalizeGrid } from '@/lib/kicad/normalize-grid';
import { parseBoardTheme } from '@/lib/kicad/parse-board-theme';
import { removeStackupEntry } from '@/lib/kicad/remove-stackup-entry';
import { saveLayerPreset } from '@/lib/kicad/save-layer-preset';
import { themeColours } from '@/lib/kicad/theme-colours';
import { updateStackupEntry } from '@/lib/kicad/update-stackup-entry';

/**
 * Board appearance + stackup editor (slice 33): layer types/user names,
 * technical toggles, opacity, solo, favourites, colour themes with
 * import/export, layer presets, per-entry stackup editing,
 * finish/mask/silk, origins, grid presets + magnetic toggles.
 */
export function BoardAppearanceSection({
  setup,
  onSetup,
  hidden,
  onHidden,
}: {
  setup: BoardDesignSetup;
  onSetup: (setup: BoardDesignSetup) => void;
  hidden: ReadonlySet<string>;
  onHidden: (hidden: Set<string>) => void;
}) {
  const { t } = useTranslation();
  const [presetName, setPresetName] = useState('');
  const [themeText, setThemeText] = useState('');
  const [themeError, setThemeError] = useState('');
  const [themeSubmitted, setThemeSubmitted] = useState(false);
  const [presetSubmitted, setPresetSubmitted] = useState(false);
  const appearance = normalizeAppearance(setup.appearance);
  const grid = normalizeGrid(setup.grid);
  const colours = themeColours(setup);
  const patchAppearance = (patch: Partial<typeof appearance>) =>
    onSetup({ ...setup, appearance: { ...appearance, ...patch } });
  const selectClass = 'h-7 rounded-md border bg-transparent px-1 text-xs';
  const themeErrors = themeSubmitted
    ? validateRequiredText(
        [{ fieldId: 'kicad-theme-json', label: 'Theme JSON', value: themeText }],
        t('formFieldRequired'),
      )
    : [];
  const themeTextError = themeErrors[0]?.message;
  const presetErrors = presetSubmitted
    ? validateRequiredText(
        [{ fieldId: 'kicad-preset-name', label: 'Preset name', value: presetName }],
        t('formFieldRequired'),
      )
    : [];
  const presetNameError = presetErrors[0]?.message;
  const submitImportTheme = () => {
    setThemeSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'kicad-theme-json', label: 'Theme JSON', value: themeText }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    try {
      onSetup(applyBoardTheme(setup, parseBoardTheme(themeText)));
      setThemeText('');
      setThemeError('');
      setThemeSubmitted(false);
    } catch (error) {
      setThemeError(error instanceof Error ? error.message : 'Invalid theme');
    }
  };
  const submitSavePreset = () => {
    setPresetSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'kicad-preset-name', label: 'Preset name', value: presetName }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    onSetup(saveLayerPreset(setup, presetName.trim(), [...hidden]));
    setPresetName('');
    setPresetSubmitted(false);
  };

  return (
    <div className="mt-2 flex flex-col gap-1">
      <p className="text-xs font-medium text-muted-foreground">Layers & appearance</p>
      <div className="flex flex-wrap items-center gap-1">
        <select
          aria-label="Board colour theme"
          className={selectClass}
          value={appearance.themeId}
          onChange={(event) => {
            const theme = BOARD_THEMES.find((entry) => entry.id === event.target.value);
            if (theme) onSetup(applyBoardTheme(setup, theme));
          }}
        >
          {BOARD_THEMES.map((theme) => (
            <option key={theme.id} value={theme.id}>
              {theme.name}
            </option>
          ))}
          {appearance.themeId === 'custom' && <option value="custom">Custom</option>}
        </select>
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={appearance.highContrast}
            onChange={(event) => patchAppearance({ highContrast: event.target.checked })}
          />
          High contrast
        </label>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() =>
            downloadFiles([{ filename: 'board-theme.json', content: exportBoardTheme(setup) }])
          }
        >
          Export theme
        </Button>
      </div>
      <FormErrorSummary errors={themeErrors} />
      <label htmlFor="kicad-theme-json" className="text-xs">
        Theme JSON
        <RequiredMark />
      </label>
      <div className="flex gap-1">
        <Input
          id="kicad-theme-json"
          className="h-7"
          placeholder="Paste theme JSON to import"
          aria-required
          aria-invalid={themeTextError ? true : undefined}
          aria-describedby={themeTextError ? 'kicad-theme-json-error' : undefined}
          value={themeText}
          onChange={(event) => setThemeText(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && submitImportTheme()}
        />
        <Button type="button" size="sm" onClick={submitImportTheme}>
          Import
        </Button>
      </div>
      {themeTextError ? (
        <p id="kicad-theme-json-error" className="text-xs text-destructive">
          {themeTextError}
        </p>
      ) : null}
      {themeError && <p className="text-xs text-destructive">{themeError}</p>}

      <div className="flex flex-wrap gap-1">
        {[...builtinLayerPresets(setup), ...(setup.layerPresets ?? [])].map((preset) => (
          <Button
            key={preset.name}
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onHidden(new Set(applyLayerPreset(setup, preset)))}
          >
            {preset.name}
          </Button>
        ))}
      </div>
      <FormErrorSummary errors={presetErrors} />
      <label htmlFor="kicad-preset-name" className="text-xs">
        Preset name
        <RequiredMark />
      </label>
      <div className="flex gap-1">
        <Input
          id="kicad-preset-name"
          className="h-7"
          placeholder="Preset name"
          aria-required
          aria-invalid={presetNameError ? true : undefined}
          aria-describedby={presetNameError ? 'kicad-preset-name-error' : undefined}
          value={presetName}
          onChange={(event) => setPresetName(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && submitSavePreset()}
        />
        <Button type="button" size="sm" onClick={submitSavePreset}>
          Save preset
        </Button>
      </div>
      {presetNameError ? (
        <p id="kicad-preset-name-error" className="text-xs text-destructive">
          {presetNameError}
        </p>
      ) : null}

      {boardLayersForSetup(setup).map((layer) => {
        const isCopper = copperLayerNames(setup.copperLayers).includes(layer.name);
        const favourite = appearance.favourites.includes(layer.name);
        return (
          <div key={layer.name} className="flex items-center gap-1 text-xs">
            <span
              className="inline-block h-3 w-3 shrink-0 rounded-sm"
              style={{ background: colours[layer.name] ?? '#888' }}
            />
            <span className="w-20 shrink-0 truncate">
              {setup.userLayerNames[layer.name] || layer.name}
            </span>
            {isCopper ? (
              <select
                aria-label={`${layer.name} type`}
                className={selectClass}
                value={setup.layerTypes[layer.name] ?? 'signal'}
                onChange={(event) =>
                  onSetup({
                    ...setup,
                    layerTypes: {
                      ...setup.layerTypes,
                      [layer.name]: event.target.value as CopperLayerType,
                    },
                  })
                }
              >
                {(['signal', 'power', 'mixed', 'jumper'] as const).map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            ) : (
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={!setup.disabledTechnicalLayers.includes(layer.name)}
                  onChange={(event) =>
                    onSetup({
                      ...setup,
                      disabledTechnicalLayers: event.target.checked
                        ? setup.disabledTechnicalLayers.filter((name) => name !== layer.name)
                        : [...setup.disabledTechnicalLayers, layer.name],
                    })
                  }
                />
                on
              </label>
            )}
            <input
              aria-label={`${layer.name} opacity`}
              type="range"
              min={0}
              max={100}
              className="w-16"
              value={Math.round((appearance.opacity[layer.name] ?? 1) * 100)}
              onChange={(event) =>
                patchAppearance({
                  opacity: {
                    ...appearance.opacity,
                    [layer.name]: Number(event.target.value) / 100,
                  },
                })
              }
            />
            <Button
              type="button"
              size="sm"
              variant={appearance.soloLayer === layer.name ? 'secondary' : 'ghost'}
              onClick={() =>
                patchAppearance({
                  soloLayer: appearance.soloLayer === layer.name ? null : layer.name,
                })
              }
            >
              Solo
            </Button>
            <Button
              type="button"
              size="sm"
              variant={favourite ? 'secondary' : 'ghost'}
              aria-label={`Favourite ${layer.name}`}
              onClick={() =>
                patchAppearance({
                  favourites: favourite
                    ? appearance.favourites.filter((name) => name !== layer.name)
                    : [...appearance.favourites, layer.name],
                })
              }
            >
              ★
            </Button>
            <ColorPicker
              compact
              label={`${layer.name} colour`}
              value={colours[layer.name] ?? '#888888'}
              onChange={(value) =>
                patchAppearance({
                  customColours: { ...appearance.customColours, [layer.name]: value },
                })
              }
            />
          </div>
        );
      })}
      {TECHNICAL_LAYERS.filter((name) => setup.disabledTechnicalLayers.includes(name)).map(
        (name) => (
          <label key={name} className="flex items-center gap-1 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={false}
              onChange={() =>
                onSetup({
                  ...setup,
                  disabledTechnicalLayers: setup.disabledTechnicalLayers.filter(
                    (entry) => entry !== name,
                  ),
                })
              }
            />
            {name} (disabled)
          </label>
        ),
      )}
      <div className="flex gap-1">
        <Input className="h-7" placeholder="Layer (e.g. F.Cu)" id="kicad-user-layer" />
        <Input className="h-7" placeholder="User name" id="kicad-user-layer-name" />
        <Button
          type="button"
          size="sm"
          onClick={() => {
            const layer = (
              document.getElementById('kicad-user-layer') as HTMLInputElement
            )?.value.trim();
            const name = (
              document.getElementById('kicad-user-layer-name') as HTMLInputElement
            )?.value.trim();
            if (layer)
              onSetup({ ...setup, userLayerNames: { ...setup.userLayerNames, [layer]: name } });
          }}
        >
          Rename
        </Button>
      </div>

      <p className="mt-1 text-xs font-medium text-muted-foreground">Stackup</p>
      {setup.stackup.entries.map((entry, index) => (
        <div key={`${entry.name}-${entry.kind}`} className="flex items-center gap-1 text-xs">
          <span className="w-16 shrink-0 truncate">{entry.name}</span>
          <span className="w-14 shrink-0 text-muted-foreground">{entry.kind}</span>
          <Input
            className="h-7 w-20"
            aria-label={`${entry.name} material`}
            defaultValue={entry.material ?? ''}
            key={`m-${entry.name}-${entry.material ?? ''}`}
            onBlur={(event) =>
              onSetup(updateStackupEntry(setup, index, { material: event.target.value }))
            }
          />
          <NumericInput
            className="h-7 w-16"
            aria-label={`${entry.name} thickness mm`}
            step={0.005}
            min={0.001}
            unit="mm"
            value={entry.thicknessMm}
            onChange={(value) => onSetup(updateStackupEntry(setup, index, { thicknessMm: value }))}
          />
          {entry.kind === 'dielectric' && (
            <NumericInput
              className="h-7 w-14"
              aria-label={`${entry.name} epsilon r`}
              step={0.1}
              min={1}
              value={entry.epsilonR ?? 4.5}
              onChange={(value) => onSetup(updateStackupEntry(setup, index, { epsilonR: value }))}
            />
          )}
          {entry.kind !== 'copper' && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`Remove ${entry.name}`}
              onClick={() => onSetup(removeStackupEntry(setup, index))}
            >
              ✕
            </Button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onSetup(addStackupCopperLayer(setup))}
        >
          Add copper layer
        </Button>
        {(
          [
            ['Finish', 'copperFinish', COPPER_FINISHES],
            ['Mask', 'maskColour', MASK_COLOURS],
            ['Silk', 'silkColour', SILK_COLOURS],
          ] as const
        ).map(([label, key, options]) => (
          <label key={key} className="flex items-center gap-1 text-xs">
            {label}
            <select
              className={selectClass}
              value={setup.stackup[key]}
              onChange={(event) =>
                onSetup({ ...setup, stackup: { ...setup.stackup, [key]: event.target.value } })
              }
            >
              {options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      <p className="mt-1 text-xs font-medium text-muted-foreground">Origins & grid</p>
      {(
        [
          ['Board origin', 'origin'],
          ['Aux origin', 'auxOrigin'],
          ['Grid origin', 'gridOrigin'],
        ] as const
      ).map(([label, key]) => (
        <div key={key} className="flex items-center gap-1 text-xs">
          <span className="w-24">{label}</span>
          {([0, 1] as const).map((axis) => (
            <NumericInput
              key={axis}
              className="h-7 w-20"
              step={0.5}
              aria-label={`${label} ${axis === 0 ? 'x' : 'y'}`}
              value={setup[key][axis]}
              id={`kicad-${key}-${axis}`}
              onChange={(value) => {
                const next: [number, number] = [...setup[key]];
                next[axis] = value;
                onSetup({ ...setup, [key]: next });
              }}
            />
          ))}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          aria-label="Grid preset"
          className={selectClass}
          value={grid.presetId}
          onChange={(event) => {
            const preset = GRID_PRESETS.find((entry) => entry.id === event.target.value);
            if (preset)
              onSetup({
                ...setup,
                grid: { ...grid, presetId: preset.id, xMm: preset.xMm, yMm: preset.yMm },
              });
          }}
        >
          {GRID_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
          {grid.presetId === 'custom' && <option value="custom">Custom</option>}
        </select>
        {(['pads', 'trackEnds', 'graphics', 'origin'] as const).map((key) => (
          <label key={key} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={grid.magnetic[key]}
              onChange={(event) =>
                onSetup({
                  ...setup,
                  grid: { ...grid, magnetic: { ...grid.magnetic, [key]: event.target.checked } },
                })
              }
            />
            {key === 'trackEnds' ? 'track ends' : key}
          </label>
        ))}
      </div>
    </div>
  );
}
