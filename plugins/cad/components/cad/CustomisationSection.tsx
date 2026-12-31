import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { bindingLabel, useKeybindingsVersion } from '@dockflow/lib/keybindings';
import { useMutation } from '@tanstack/react-query';
import { Play, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  CadCustomisation,
  CadDesign,
  CadMousePreset,
  CadWorkspaceId,
} from '../../functions/cad-types';
import {
  CAD_COMMANDS,
  CAD_SCRIPT_HELP,
  CAD_WORKSPACES,
  MOUSE_PRESETS,
  normalizeCustomisation,
} from '../../functions/customisation';
import { getCadHost } from '../cad-host/get-cad-host';

/**
 * Customisation sidebar section (Fusion parity §17): toolbar pins
 * per workspace, shortcut bar (S) set, marking menus per context,
 * Fusion-default keybindings (rebindable in Settings → Keybindings,
 * conflict-checked), mouse/navigation presets, preferences, add-in
 * manifests, sandboxed script console, macro recording/replay and
 * batch operations. Workspace layouts persist per account via the
 * shell layout system.
 */

const selectClass = 'h-7 w-full rounded-md border border-border bg-background px-1 text-xs';

export function CustomisationSection({
  design,
  designName,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  designName: string;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string | null) => void;
}) {
  useKeybindingsVersion();
  const trpc = getCadHost().useCadApi();
  const scriptRun = useMutation(trpc.cad.scriptRun.mutationOptions());
  const addInParse = useMutation(trpc.cad.customisationAddIn.mutationOptions());
  const batch = useMutation(trpc.cad.batchPlan.mutationOptions());
  const customisation = normalizeCustomisation(design.customisation);
  const [workspace, setWorkspace] = useState<CadWorkspaceId>('solid');
  const [context, setContext] = useState('face');
  const [script, setScript] = useState(
    "design.add_box('Plate', 40, 30, 5)\nprint(design.features)",
  );
  const [manifest, setManifest] = useState('');
  const { t } = useTranslation();
  const [manifestSubmitted, setManifestSubmitted] = useState(false);
  const [manifestServerError, setManifestServerError] = useState<string | null>(null);
  const manifestErrors = manifestSubmitted
    ? collectFormErrors([
        {
          fieldId: 'cad-addin-manifest',
          label: 'Add-in manifest JSON',
          message: !manifest.trim() ? t('formFieldRequired') : manifestServerError,
        },
      ])
    : [];
  const [output, setOutput] = useState('');

  const update = (next: CadCustomisation) => onChange({ ...design, customisation: next });
  const toggleIn = (ids: string[], id: string) =>
    ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id];
  const pins = customisation.toolbarPins[workspace] ?? [];
  const marking = customisation.markingMenus[context] ?? [];
  const prefs = customisation.preferences;

  const commandRow = (
    command: (typeof CAD_COMMANDS)[number],
    checked: boolean,
    onToggle: () => void,
  ) => (
    <li key={command.id} className="flex items-center gap-1 text-xs">
      <Checkbox
        checked={checked}
        onCheckedChange={onToggle}
        aria-label={`Toggle ${command.label}`}
      />
      <span className="min-w-0 flex-1 truncate">{command.label}</span>
      <span className="text-muted-foreground">{bindingLabel(command.id)}</span>
    </li>
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <SlidersHorizontal className="size-3.5" /> Customisation & API
      </div>

      <label className="block text-caption text-muted-foreground">
        Toolbar pins — workspace
        <ChoiceSelect
          className={selectClass}
          value={workspace}
          onValueChange={(event) => setWorkspace(event as CadWorkspaceId)}
        >
          {CAD_WORKSPACES.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      <ul className="max-h-36 space-y-0.5 overflow-auto">
        {CAD_COMMANDS.filter((c) => c.workspace === workspace).map((command) =>
          commandRow(command, pins.includes(command.id), () =>
            update({
              ...customisation,
              toolbarPins: {
                ...customisation.toolbarPins,
                [workspace]: toggleIn(pins, command.id),
              },
            }),
          ),
        )}
      </ul>

      <div className="text-caption font-medium text-muted-foreground">
        Shortcut bar (S) — {customisation.shortcutBar.length} commands
      </div>
      <ul className="max-h-28 space-y-0.5 overflow-auto">
        {CAD_COMMANDS.map((command) =>
          commandRow(command, customisation.shortcutBar.includes(command.id), () =>
            update({
              ...customisation,
              shortcutBar: toggleIn(customisation.shortcutBar, command.id),
            }),
          ),
        )}
      </ul>

      <label className="block text-caption text-muted-foreground">
        Marking menu — context
        <ChoiceSelect
          className={selectClass}
          value={context}
          onValueChange={(event) => setContext(event)}
        >
          {Object.keys(customisation.markingMenus).map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      <ul className="max-h-28 space-y-0.5 overflow-auto">
        {CAD_COMMANDS.map((command) =>
          commandRow(command, marking.includes(command.id), () =>
            update({
              ...customisation,
              markingMenus: {
                ...customisation.markingMenus,
                [context]: toggleIn(marking, command.id),
              },
            }),
          ),
        )}
      </ul>

      <label className="block text-caption text-muted-foreground">
        Mouse / navigation preset
        <ChoiceSelect
          className={selectClass}
          value={customisation.mousePreset}
          onValueChange={(event) =>
            update({ ...customisation, mousePreset: event as CadMousePreset })
          }
        >
          {Object.entries(MOUSE_PRESETS).map(([id, preset]) => (
            <option key={id} value={id}>
              {preset.label} — orbit {preset.orbit}, pan {preset.pan}
            </option>
          ))}
        </ChoiceSelect>
      </label>

      <div className="grid grid-cols-2 gap-1">
        <label className="text-caption text-muted-foreground">
          Units
          <ChoiceSelect
            className={selectClass}
            value={prefs.units}
            onValueChange={(event) =>
              update({
                ...customisation,
                preferences: { ...prefs, units: event as typeof prefs.units },
              })
            }
          >
            {['mm', 'cm', 'm', 'in', 'ft'].map((unit) => (
              <option key={unit} value={unit}>
                {unit}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label htmlFor="cad-pref-precision" className="text-caption text-muted-foreground">
          Precision
          <NumericInput
            className="h-7 text-xs"
            id="cad-pref-precision"
            aria-label="Precision"
            step={1}
            value={prefs.precision}
            onChange={(precision) =>
              update({ ...customisation, preferences: { ...prefs, precision } })
            }
          />
        </label>
        <label className="text-caption text-muted-foreground">
          Graphics quality
          <ChoiceSelect
            className={selectClass}
            value={prefs.graphicsQuality}
            onValueChange={(event) =>
              update({
                ...customisation,
                preferences: {
                  ...prefs,
                  graphicsQuality: event as typeof prefs.graphicsQuality,
                },
              })
            }
          >
            {['low', 'medium', 'high'].map((quality) => (
              <option key={quality} value={quality}>
                {quality}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label htmlFor="cad-pref-autosave" className="text-caption text-muted-foreground">
          Autosave (s)
          <NumericInput
            className="h-7 text-xs"
            id="cad-pref-autosave"
            aria-label="Autosave (s)"
            step={1}
            unit="s"
            value={prefs.autosaveIntervalSec}
            onChange={(autosaveIntervalSec) =>
              update({ ...customisation, preferences: { ...prefs, autosaveIntervalSec } })
            }
          />
        </label>
        <label htmlFor="cad-pref-material" className="text-caption text-muted-foreground">
          Default material
          <Input
            className="h-7 text-xs"
            id="cad-pref-material"
            value={prefs.defaultMaterialId}
            onChange={(event) =>
              update({
                ...customisation,
                preferences: { ...prefs, defaultMaterialId: event.target.value },
              })
            }
          />
        </label>
        <label className="text-caption text-muted-foreground">
          Thread standard
          <ChoiceSelect
            className={selectClass}
            value={prefs.threadStandard}
            onValueChange={(event) =>
              update({
                ...customisation,
                preferences: {
                  ...prefs,
                  threadStandard: event as typeof prefs.threadStandard,
                },
              })
            }
          >
            <option value="iso-metric">ISO metric</option>
            <option value="ansi-unified">ANSI unified</option>
            <option value="bspt">BSPT</option>
          </ChoiceSelect>
        </label>
        <label htmlFor="cad-pref-snap" className="text-caption text-muted-foreground">
          Snap increment mm
          <NumericInput
            className="h-7 text-xs"
            id="cad-pref-snap"
            aria-label="Snap increment mm"
            step={0.01}
            value={prefs.snapIncrementMm}
            onChange={(snapIncrementMm) =>
              update({ ...customisation, preferences: { ...prefs, snapIncrementMm } })
            }
          />
        </label>
        <label htmlFor="cad-pref-viewport-bg" className="text-caption text-muted-foreground">
          Viewport background (blank = theme)
          <Input
            className="h-7 text-xs"
            id="cad-pref-viewport-bg"
            value={prefs.viewportBackground}
            placeholder="theme"
            onChange={(event) =>
              update({
                ...customisation,
                preferences: { ...prefs, viewportBackground: event.target.value },
              })
            }
          />
        </label>
      </div>
      <div className="flex gap-3 text-xs">
        <label className="flex items-center gap-1">
          <Checkbox
            checked={prefs.sketchInference}
            onCheckedChange={(event) =>
              update({
                ...customisation,
                preferences: { ...prefs, sketchInference: event },
              })
            }
          />
          Sketch inference
        </label>
        <label className="flex items-center gap-1">
          <Checkbox
            checked={prefs.sketchSnapping}
            onCheckedChange={(event) =>
              update({
                ...customisation,
                preferences: { ...prefs, sketchSnapping: event },
              })
            }
          />
          Snapping
        </label>
      </div>
      <p className="text-caption text-muted-foreground">
        Keybindings use Fusion defaults (L/C/E/Q/S…) and rebind in Settings → Keybindings with
        conflict detection. Workspace layouts persist per account via the shell layout system.
      </p>

      <div className="text-caption font-medium text-muted-foreground">
        Add-ins ({customisation.addIns.length})
      </div>
      <FormErrorSummary errors={manifestErrors} />
      <label htmlFor="cad-addin-manifest" className="block text-caption text-muted-foreground">
        Add-in manifest JSON
        <RequiredMark />
      </label>
      <Textarea
        id="cad-addin-manifest"
        className="h-20 w-full rounded-md border border-border bg-background px-2 py-1 font-mono text-caption"
        placeholder='{"id":"gear-tools","name":"Gear Tools","commands":[{"id":"gear.create","label":"Create gear","workspace":"solid"}]}'
        value={manifest}
        aria-required
        aria-invalid={manifestErrors.length > 0 || undefined}
        aria-describedby={manifestErrors.length > 0 ? 'cad-addin-manifest-error' : undefined}
        onChange={(event) => {
          setManifest(event.target.value);
          setManifestServerError(null);
        }}
      />
      {manifestErrors[0] ? (
        <p id="cad-addin-manifest-error" className="text-xs text-destructive">
          {manifestErrors[0].message}
        </p>
      ) : null}
      <Button
        size="sm"
        variant="outline"
        className="h-7 text-xs"
        disabled={addInParse.isPending}
        onClick={async () => {
          setManifestSubmitted(true);
          if (!manifest.trim()) {
            focusFormField('cad-addin-manifest');
            return;
          }
          const result = await addInParse.mutateAsync({ manifestText: manifest });
          if (!result.addIn) {
            setManifestServerError(result.errors.join('; '));
            onNotice(result.errors.join('; '));
            focusFormField('cad-addin-manifest');
            return;
          }
          setManifestServerError(null);
          setManifestSubmitted(false);
          update({
            ...customisation,
            addIns: [
              ...customisation.addIns.filter((a) => a.id !== result.addIn?.id),
              result.addIn as CadCustomisation['addIns'][number],
            ],
          });
          setOutput(
            `add-in ${result.addIn.name} registered: ${result.addIn.commands.length} toolbar commands`,
          );
        }}
      >
        Register add-in
      </Button>

      <div className="text-caption font-medium text-muted-foreground">
        Script console (sandboxed)
      </div>
      <pre className="whitespace-pre-wrap text-mini text-muted-foreground">{CAD_SCRIPT_HELP}</pre>
      <Textarea
        className="h-24 w-full rounded-md border border-border bg-background px-2 py-1 font-mono text-caption"
        aria-label="CAD script"
        value={script}
        onChange={(event) => setScript(event.target.value)}
      />
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          className="h-7 text-xs"
          onClick={async () => {
            try {
              const result = await scriptRun.mutateAsync({
                document: design,
                script,
                recordMacro: customisation.macroRecording,
              });
              onChange(result.design as CadDesign);
              setOutput([...result.output, ...result.errors.map((e) => `error: ${e}`)].join('\n'));
            } catch (e) {
              onNotice(e instanceof Error ? e.message : 'Script failed');
            }
          }}
        >
          <Play className="size-3" /> Run script
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() =>
            update({ ...customisation, macroRecording: !customisation.macroRecording })
          }
        >
          {customisation.macroRecording ? 'Stop recording' : 'Record macro'} (
          {customisation.macro.length})
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={customisation.macro.length === 0}
          onClick={() => setScript(customisation.macro.map((step) => step.script).join('\n'))}
        >
          Macro → script
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={async () => {
            const plan = await batch.mutateAsync({ document: design, designName });
            setOutput(
              [
                ...plan.configurationExports.map((e) => `export ${e.filename}`),
                ...plan.camRegenerations.map((c) => `regen CAM ${c.name} (${c.operations} ops)`),
                ...plan.drawingExports.map((d) => `drawing ${d.name}: ${d.formats.join('/')}`),
              ].join('\n') || 'nothing to batch',
            );
          }}
        >
          Batch plan
        </Button>
      </div>
      {output && (
        <pre className="whitespace-pre-wrap rounded-md bg-muted/50 px-2 py-1 text-caption">
          {output}
        </pre>
      )}
    </div>
  );
}
