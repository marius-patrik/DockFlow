import {
  ChevronRight,
  Download,
  Redo,
  RotateCcw,
  Undo,
  Upload,
} from '@dockflow/lib/components/AnimatedIcon';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { Separator } from '@dockflow/lib/components/ui/separator';
import { Slider } from '@dockflow/lib/components/ui/slider';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { checkContrast } from '@dockflow/lib/contrast/check-contrast';
import { fixContrast } from '@dockflow/lib/contrast/fix-contrast';
import { normalizeSearchText } from '@dockflow/lib/palette/normalize-search-text';
import { updateSettingsValues, useSetting } from '@dockflow/lib/settings';
import { useResolvedTheme } from '@dockflow/lib/shell-host/use-resolved-theme';
import {
  parseThemeOverrides,
  type ThemeOverrides,
  type ThemeVariable,
  themeValue,
} from '@dockflow/lib/theme';
import { THEME_GROUPS, THEME_PRESETS, THEME_VARIABLES } from '@dockflow/lib/theme-registry';
import { THEME_VAR_USAGE } from '@dockflow/lib/theme-var-usage-data';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { classifyThemeVar } from '../functions/classify-theme-var';
import { emptyThemeEditHistory } from '../functions/empty-theme-edit-history';
import { recordThemeEdit } from '../functions/record-theme-edit';
import { redoThemeEdit } from '../functions/redo-theme-edit';
import { referencedBy } from '../functions/referenced-by';
import type { ThemeEditHistory } from '../functions/theme-edit-history';
import { undoThemeEdit } from '../functions/undo-theme-edit';
import { ThemeVarStructuredEditor } from './ThemeVarStructuredEditor';

// Grouped once at module load instead of filtering all variables per group
// on every render (colour-picker drags re-render this editor constantly).
const VARIABLES_BY_GROUP: [string, ThemeVariable[]][] = THEME_GROUPS.map((group) => [
  group,
  THEME_VARIABLES.filter((variable) => variable.group === group),
]);
const SEARCH_RESULT_LIMIT = 60;

// "Where used" (styling §X): consumption counts by area from the
// generated index, plus registry chaining (vars whose defaults
// reference this one). Built once at lazy-module load.
const WHERE_USED = new Map<string, string>(
  THEME_VARIABLES.map((variable) => {
    const usage = THEME_VAR_USAGE[variable.name] ?? [];
    const total = usage.reduce((sum, entry) => sum + entry.count, 0);
    const areas = usage.map((entry) => `${entry.area} ${entry.count}`).join(' · ');
    const followers = referencedBy(THEME_VARIABLES, variable.name);
    const parts = [
      total > 0 ? `Used ${total}× (${areas})` : 'Not consumed directly',
      ...(followers.length > 0 ? [`feeds ${followers.join(', ')}`] : []),
    ];
    return [variable.name, parts.join(' — ')];
  }),
);

/**
 * Parametric theme editor: every registered CSS variable (packages/client/src/lib/theme.ts)
 * is adjustable per mode, with presets and JSON import/export. Overrides
 * persist in settings (`appearance.themeVars`) — localStorage + account.
 */
export function ThemeEditor() {
  const resolvedTheme = useResolvedTheme();
  const [mode, setMode] = useState<'dark' | 'light'>(resolvedTheme);
  // Groups start collapsed: rows (and their colour pickers) only mount for
  // the group being edited, not all ~128 variables at once.
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(new Set());
  const [search, setSearch] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const rawOverrides = useSetting<unknown>('appearance.themeVars');
  const overrides = useMemo(() => parseThemeOverrides(rawOverrides), [rawOverrides]);

  const overridesRef = useRef(overrides);
  const modeRef = useRef(mode);
  useEffect(() => {
    overridesRef.current = overrides;
    modeRef.current = mode;
  }, [overrides, mode]);

  const [history, setHistory] = useState<ThemeEditHistory<ThemeOverrides>>(emptyThemeEditHistory);
  const save = useCallback((next: ThemeOverrides) => {
    const previous = overridesRef.current;
    if (JSON.stringify(previous) !== JSON.stringify(next)) {
      setHistory((current) =>
        recordThemeEdit(current, previous, (a, b) => JSON.stringify(a) === JSON.stringify(b)),
      );
    }
    overridesRef.current = next;
    updateSettingsValues({ 'appearance.themeVars': next });
  }, []);
  const undo = useCallback(() => {
    setHistory((current) => {
      const result = undoThemeEdit(current, overridesRef.current);
      if (!result) return current;
      overridesRef.current = result.value;
      updateSettingsValues({ 'appearance.themeVars': result.value });
      return result.history;
    });
  }, []);
  const redo = useCallback(() => {
    setHistory((current) => {
      const result = redoThemeEdit(current, overridesRef.current);
      if (!result) return current;
      overridesRef.current = result.value;
      updateSettingsValues({ 'appearance.themeVars': result.value });
      return result.history;
    });
  }, []);

  const setVar = useCallback(
    (variable: ThemeVariable, value: string) => {
      const current = overridesRef.current;
      const activeMode = modeRef.current;
      save({
        ...current,
        preset: undefined,
        [activeMode]: { ...current[activeMode], [variable.name]: value },
      });
    },
    [save],
  );

  const resetVar = useCallback(
    (variable: ThemeVariable) => {
      const current = overridesRef.current;
      const activeMode = modeRef.current;
      const modeVars = { ...current[activeMode] };
      delete modeVars[variable.name];
      save({ ...current, preset: undefined, [activeMode]: modeVars });
    },
    [save],
  );

  const toggleGroup = useCallback((group: string) => {
    setExpandedGroups((previous) => {
      const next = new Set(previous);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  }, []);

  const resetGroup = (group: string) => {
    const modeVars = { ...overrides[mode] };
    for (const variable of THEME_VARIABLES.filter((v) => v.group === group)) {
      delete modeVars[variable.name];
    }
    save({ ...overrides, preset: undefined, [mode]: modeVars });
  };

  const applyPreset = (presetId: string) => {
    const preset = THEME_PRESETS.find((entry) => entry.id === presetId);
    if (!preset) return;
    setMode(preset.mode);
    setHistory((current) =>
      recordThemeEdit(current, overrides, (a, b) => JSON.stringify(a) === JSON.stringify(b)),
    );
    updateSettingsValues({
      'appearance.theme': preset.mode,
      'appearance.themeVars': {
        ...overrides,
        preset: preset.id,
        [preset.mode]: { ...preset.vars },
      } satisfies ThemeOverrides,
    });
    toast.add({ title: `Theme preset: ${preset.label}` });
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(overrides, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'dockflow-theme.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importJson = () => {
    try {
      const parsed = parseThemeOverrides(JSON.parse(importText));
      save(parsed);
      setImportOpen(false);
      toast.add({ title: 'Theme imported' });
    } catch {
      toast.add({ title: 'Invalid theme JSON' });
    }
  };

  const overriddenCount = Object.keys(overrides[mode]).length;

  // WCAG contrast over the declared pairs (packages/client/src/lib/contrast), measured on
  // the effective editor values: registry defaults + this mode's
  // overrides (profile activation writes its stack into the same
  // overrides, so this is what the shell paints).
  const colorVars = useMemo(() => {
    const vars = new Map<string, string>();
    for (const variable of THEME_VARIABLES) {
      if (variable.type === 'color') vars.set(variable.name, themeValue(variable, mode, overrides));
    }
    return vars;
  }, [mode, overrides]);
  const contrast = useMemo(() => checkContrast(colorVars), [colorVars]);
  // One-click fix: smallest foreground blend reaching AA, written
  // into the foreground var through the same save path (undoable).
  const fixFailure = useCallback(
    (foreground: string, background: string, threshold: number) => {
      const variable = THEME_VARIABLES.find((entry) => entry.name === foreground);
      const foregroundRaw = colorVars.get(foreground);
      const backgroundRaw = colorVars.get(background);
      if (!variable || foregroundRaw === undefined || backgroundRaw === undefined) return;
      const fixed = fixContrast(foregroundRaw, backgroundRaw, colorVars, threshold);
      if (fixed) setVar(variable, fixed);
    },
    [colorVars, setVar],
  );
  const contrastFailures = useMemo(() => contrast.filter((result) => !result.pass), [contrast]);
  const contrastWarningByVar = useMemo(() => {
    const byVar = new Map<string, string>();
    for (const failure of contrastFailures) {
      const text = `${failure.ratio}:1 < ${failure.threshold}:1`;
      if (!byVar.has(failure.foreground)) byVar.set(failure.foreground, text);
      if (!byVar.has(failure.background)) byVar.set(failure.background, text);
    }
    return byVar;
  }, [contrastFailures]);

  const query = normalizeSearchText(search.trim());
  const searchMatches = useMemo(() => {
    if (!query) return null;
    return THEME_VARIABLES.filter((variable) =>
      normalizeSearchText(
        `${variable.label} ${variable.name} ${variable.group} ${classifyThemeVar(variable).kind}`,
      ).includes(query),
    );
  }, [query]);

  return (
    <div className="box-border w-full min-w-0 max-w-3xl space-y-6 p-4">
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-medium">Theme variables</h3>
          <p className="text-sm text-muted-foreground">
            Every styling element comes from these variables ({THEME_VARIABLES.length} registered).
            Changes apply live and sync to your account. Editing {mode} mode
            {overriddenCount > 0 ? ` · ${overriddenCount} overridden` : ''}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {THEME_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              size="sm"
              variant={overrides.preset === preset.id ? 'default' : 'outline'}
              onClick={() => applyPreset(preset.id)}
            >
              {preset.label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-md border border-border">
            {(['dark', 'light'] as const).map((entry) => (
              <Button
                variant="secondary"
                size="default"
                key={entry}
                type="button"
                aria-pressed={mode === entry}
                data-highlight-active={mode === entry || undefined}
                className={`px-3 py-1.5 text-sm capitalize ${
                  mode === entry ? 'font-medium' : 'text-muted-foreground'
                }`}
                onClick={() => setMode(entry)}
              >
                {entry}
              </Button>
            ))}
          </div>
          <Button size="sm" variant="ghost" onClick={undo} disabled={history.past.length === 0}>
            <Undo /> Undo
          </Button>
          <Button size="sm" variant="ghost" onClick={redo} disabled={history.future.length === 0}>
            <Redo /> Redo
          </Button>
          <Button size="sm" variant="ghost" onClick={exportJson}>
            <Download /> Export JSON
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setImportOpen(true)}>
            <Upload /> Import JSON
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => save({ dark: {}, light: {} })}
            disabled={
              Object.keys(overrides.dark).length + Object.keys(overrides.light).length === 0
            }
          >
            <RotateCcw /> Reset all
          </Button>
        </div>
      </div>

      <Input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search variables…"
        aria-label="Search theme variables"
      />

      {contrastFailures.length > 0 ? (
        <div
          role="status"
          className="space-y-1.5 rounded-md border border-warning/50 bg-warning/10 px-3 py-2"
        >
          <p className="text-sm font-medium text-warning">
            {contrastFailures.length} contrast pair{contrastFailures.length === 1 ? '' : 's'} below
            WCAG AA in {mode} mode
          </p>
          <ul className="space-y-0.5">
            {contrastFailures.slice(0, 12).map((failure) => (
              <li
                key={`${failure.foreground} on ${failure.background}`}
                className="flex items-center gap-2"
              >
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="font-mono text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => setSearch(failure.foreground)}
                >
                  {failure.foreground} on {failure.background}: {failure.ratio}:1 &lt;{' '}
                  {failure.threshold}:1
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  type="button"
                  className="h-5 px-1.5 text-caption"
                  onClick={() =>
                    fixFailure(failure.foreground, failure.background, failure.threshold)
                  }
                >
                  Fix
                </Button>
              </li>
            ))}
          </ul>
          {contrastFailures.length > 12 ? (
            <p className="text-xs text-muted-foreground">
              …and {contrastFailures.length - 12} more, worst first. Rows involved carry a contrast
              badge.
            </p>
          ) : null}
        </div>
      ) : (
        <p role="status" className="text-xs text-muted-foreground">
          All {contrast.length} declared contrast pairs meet WCAG AA in {mode} mode.
        </p>
      )}

      {searchMatches ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {searchMatches.length} matching variable{searchMatches.length === 1 ? '' : 's'}
            {searchMatches.length > SEARCH_RESULT_LIMIT
              ? ` — showing first ${SEARCH_RESULT_LIMIT}, refine the search`
              : ''}
          </p>
          <div className="grid gap-1">
            {searchMatches.slice(0, SEARCH_RESULT_LIMIT).map((variable) => (
              <ThemeVarRow
                key={variable.name}
                variable={variable}
                value={themeValue(variable, mode, overrides)}
                overridden={variable.name in overrides[mode]}
                contrastWarning={contrastWarningByVar.get(variable.name) ?? null}
                onChange={setVar}
                onReset={resetVar}
              />
            ))}
          </div>
        </div>
      ) : (
        VARIABLES_BY_GROUP.map(([group, variables]) => {
          const expanded = expandedGroups.has(group);
          const groupOverridden = variables.filter(
            (variable) => variable.name in overrides[mode],
          ).length;
          return (
            <div key={group} className="space-y-2">
              <div className="flex items-center justify-between">
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  aria-expanded={expanded}
                  className="flex items-center gap-1 text-xs font-medium tracking-wide text-muted-foreground uppercase hover:text-foreground"
                  onClick={() => toggleGroup(group)}
                >
                  <ChevronRight
                    className={`size-3.5 transition-transform rtl:-scale-x-100 ${expanded ? 'rotate-90' : ''}`}
                  />
                  {group}
                  <span className="font-normal normal-case">
                    ({variables.length}
                    {groupOverridden > 0 ? ` · ${groupOverridden} overridden` : ''})
                  </span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 text-xs"
                  onClick={() => resetGroup(group)}
                >
                  Reset group
                </Button>
              </div>
              {expanded ? (
                <div className="grid gap-1">
                  {variables.map((variable) => (
                    <ThemeVarRow
                      key={variable.name}
                      variable={variable}
                      value={themeValue(variable, mode, overrides)}
                      overridden={variable.name in overrides[mode]}
                      contrastWarning={contrastWarningByVar.get(variable.name) ?? null}
                      onChange={setVar}
                      onReset={resetVar}
                    />
                  ))}
                </div>
              ) : null}
              <Separator />
            </div>
          );
        })
      )}

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import theme JSON</DialogTitle>
          </DialogHeader>
          <Textarea
            value={importText}
            onChange={(event) => setImportText(event.target.value)}
            placeholder='{"dark": {"--background": "oklch(0.1 0 0)"}, "light": {}}'
            className="min-h-40 font-mono text-xs"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button onClick={importJson}>Import</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const ThemeVarRow = memo(function ThemeVarRow({
  variable,
  value,
  overridden,
  contrastWarning,
  onChange,
  onReset,
}: {
  variable: ThemeVariable;
  value: string;
  overridden: boolean;
  /** Worst failing contrast pair involving this var, e.g. "3.2:1 < 4.5:1". */
  contrastWarning: string | null;
  onChange: (variable: ThemeVariable, value: string) => void;
  onReset: (variable: ThemeVariable) => void;
}) {
  const handleChange = useCallback(
    (next: string) => onChange(variable, next),
    [onChange, variable],
  );
  const id = `theme-${variable.name}`;
  return (
    <div className="flex items-start gap-2 rounded-md border border-border px-2 py-1.5">
      <div className="min-w-40 flex-1">
        <Label htmlFor={id} className="text-sm">
          {variable.label}
          {overridden ? <span className="ms-1.5 text-xs text-warning">●</span> : null}
        </Label>
        <p className="truncate font-mono text-caption text-muted-foreground">{variable.name}</p>
        <Tip content={WHERE_USED.get(variable.name) ?? ''}>
          <p className="truncate text-caption text-muted-foreground">
            {WHERE_USED.get(variable.name)}
          </p>
        </Tip>
      </div>
      {contrastWarning ? (
        <Tip content={`Below WCAG AA contrast: ${contrastWarning}`}>
          <span className="shrink-0 rounded border border-warning/50 px-1.5 py-0.5 font-mono text-caption text-warning">
            {contrastWarning}
          </span>
        </Tip>
      ) : null}
      {variable.type === 'color' ? (
        <ColorPicker
          id={id}
          value={value}
          label={variable.label}
          inputClassName="w-52"
          onChange={handleChange}
        />
      ) : variable.type === 'length' || variable.type === 'number' ? (
        <div className="flex items-center gap-2">
          <Slider
            className="w-32"
            value={[Number.parseFloat(value) || 0]}
            min={variable.min ?? 0}
            max={variable.max ?? 100}
            step={variable.step ?? 1}
            onValueChange={(next) => {
              const first = Array.isArray(next) ? next[0] : next;
              if (typeof first === 'number') handleChange(`${first}${variable.unit ?? ''}`);
            }}
          />
          <Input
            id={id}
            value={value}
            className="w-24 font-mono text-xs"
            onChange={(event) => handleChange(event.target.value)}
          />
        </div>
      ) : (
        <ThemeVarStructuredEditor variable={variable} value={value} onChange={handleChange} />
      )}
      {overridden ? (
        <Tip content="Reset to default">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Reset to default"
            className="size-7 shrink-0"
            onClick={() => onReset(variable)}
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </Tip>
      ) : null}
    </div>
  );
});
