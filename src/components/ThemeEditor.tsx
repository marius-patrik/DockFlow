import { Download, RotateCcw, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { getSettingsValues, updateSettingsValues, useSetting } from '@/lib/settings';
import {
  parseThemeOverrides,
  THEME_GROUPS,
  THEME_PRESETS,
  THEME_VARIABLES,
  type ThemeOverrides,
  type ThemeVariable,
  themeValue,
} from '@/lib/theme';
import { useAppStore } from '@/store/app-store';

/**
 * Parametric theme editor: every registered CSS variable (src/lib/theme.ts)
 * is adjustable per mode, with presets and JSON import/export. Overrides
 * persist in settings (`appearance.themeVars`) — localStorage + account.
 */
export function ThemeEditor() {
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);
  const [mode, setMode] = useState<'dark' | 'light'>(resolvedTheme);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const rawOverrides = useSetting<unknown>('appearance.themeVars');
  const overrides = useMemo(() => parseThemeOverrides(rawOverrides), [rawOverrides]);

  const save = (next: ThemeOverrides) => {
    updateSettingsValues({ 'appearance.themeVars': next });
  };

  const setVar = (variable: ThemeVariable, value: string) => {
    const next: ThemeOverrides = {
      ...overrides,
      preset: undefined,
      [mode]: { ...overrides[mode], [variable.name]: value },
    };
    save(next);
  };

  const resetVar = (variable: ThemeVariable) => {
    const modeVars = { ...overrides[mode] };
    delete modeVars[variable.name];
    save({ ...overrides, preset: undefined, [mode]: modeVars });
  };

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

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4">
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
              <button
                key={entry}
                type="button"
                className={`px-3 py-1.5 text-sm capitalize ${
                  mode === entry ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
                }`}
                onClick={() => setMode(entry)}
              >
                {entry}
              </button>
            ))}
          </div>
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

      {THEME_GROUPS.map((group) => (
        <div key={group} className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {group}
            </p>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 text-xs"
              onClick={() => resetGroup(group)}
            >
              Reset group
            </Button>
          </div>
          <div className="grid gap-1">
            {THEME_VARIABLES.filter((variable) => variable.group === group).map((variable) => (
              <ThemeVarRow
                key={variable.name}
                variable={variable}
                value={themeValue(variable, mode, overrides)}
                overridden={variable.name in overrides[mode]}
                onChange={(value) => setVar(variable, value)}
                onReset={() => resetVar(variable)}
              />
            ))}
          </div>
          <Separator />
        </div>
      ))}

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

function ThemeVarRow({
  variable,
  value,
  overridden,
  onChange,
  onReset,
}: {
  variable: ThemeVariable;
  value: string;
  overridden: boolean;
  onChange: (value: string) => void;
  onReset: () => void;
}) {
  const id = `theme-${variable.name}`;
  return (
    <div className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5">
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="text-sm">
          {variable.label}
          {overridden ? <span className="ml-1.5 text-xs text-warning">●</span> : null}
        </Label>
        <p className="truncate font-mono text-[11px] text-muted-foreground">{variable.name}</p>
      </div>
      {variable.type === 'color' ? (
        <div className="flex items-center gap-2">
          {/^#[0-9a-fA-F]{6}$/.test(value) ? (
            <Input
              type="color"
              className="h-8 w-12 cursor-pointer p-1"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              aria-label={`${variable.label} colour picker`}
            />
          ) : (
            <span
              className="size-8 shrink-0 rounded-md border border-border"
              style={{ background: value }}
            />
          )}
          <Input
            id={id}
            value={value}
            className="w-52 font-mono text-xs"
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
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
              if (typeof first === 'number') onChange(`${first}${variable.unit ?? ''}`);
            }}
          />
          <Input
            id={id}
            value={value}
            className="w-24 font-mono text-xs"
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      ) : (
        <Input
          id={id}
          value={value}
          className="w-72 font-mono text-xs"
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {overridden ? (
        <Tip content="Reset to default">
          <Button variant="ghost" size="icon" className="size-7 shrink-0" onClick={onReset}>
            <RotateCcw className="size-3.5" />
          </Button>
        </Tip>
      ) : null}
    </div>
  );
}

export function currentThemeOverrides(): ThemeOverrides {
  return parseThemeOverrides(getSettingsValues()['appearance.themeVars']);
}
