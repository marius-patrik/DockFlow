import { useMemo, useState } from 'react';
import { RotateCcw } from '@/components/AnimatedIcon';
import { ColorPicker } from '@/components/ColorPicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { groupThemeVariables } from '@/lib/group-theme-variables';
import { isTabThemeVariable } from '@/lib/is-tab-theme-variable';
import { parseThemeOverrides } from '@/lib/parse-theme-overrides';
import type { ThemeVariable } from '@/lib/theme';
import { THEME_VARIABLES } from '@/lib/theme-registry';
import { themeValue } from '@/lib/theme-value';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';
import { useResolvedTheme } from '@dockflow/lib/shell-host/use-resolved-theme';
import { SearchBox } from './shell-edit-generated-forms-search-box';

function ThemeVariableField({ variable }: { variable: ThemeVariable }) {
  const mode = useResolvedTheme();
  const rawOverrides = useSetting<unknown>('appearance.themeVars');
  const overrides = parseThemeOverrides(rawOverrides);
  const value = themeValue(variable, mode, overrides);
  const overridden = overrides[mode][variable.name] !== undefined;
  const set = (next: string) =>
    updateSettingsValues({
      'appearance.themeVars': {
        ...overrides,
        preset: undefined,
        [mode]: { ...overrides[mode], [variable.name]: next },
      },
    });
  const reset = () => {
    const modeVars = { ...overrides[mode] };
    delete modeVars[variable.name];
    updateSettingsValues({
      'appearance.themeVars': { ...overrides, preset: undefined, [mode]: modeVars },
    });
  };

  let control: React.ReactNode;
  if (variable.type === 'color') {
    control = <ColorPicker value={value} onChange={set} label={variable.label} />;
  } else if (
    (variable.type === 'length' || variable.type === 'number') &&
    variable.min !== undefined &&
    variable.max !== undefined
  ) {
    const numeric = Number.parseFloat(value) || 0;
    control = (
      <div className="flex items-center gap-2">
        <Slider
          className="flex-1"
          value={[numeric]}
          min={variable.min}
          max={variable.max}
          step={variable.step ?? 1}
          onValueChange={(next) => {
            const raw = Array.isArray(next) ? next[0] : next;
            set(variable.unit ? `${raw}${variable.unit}` : String(raw));
          }}
        />
        <span className="w-16 shrink-0 text-end text-caption text-muted-foreground tabular-nums">
          {value}
        </span>
      </div>
    );
  } else {
    control = (
      <Input
        className="h-8 font-mono text-caption"
        value={value}
        aria-label={variable.label}
        onChange={(event) => set(event.target.value)}
      />
    );
  }

  return (
    <div className="grid gap-1" data-theme-variable={variable.name}>
      <div className="flex items-center gap-1">
        <Label className="min-w-0 flex-1 truncate text-xs" title={variable.name}>
          {variable.label}
        </Label>
        {overridden ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-6 shrink-0"
            aria-label={`Reset ${variable.label}`}
            onClick={reset}
          >
            <RotateCcw className="size-3" />
          </Button>
        ) : null}
      </div>
      {control}
    </div>
  );
}

/** Every registered theme variable, grouped, searchable. */
export function ThemeVariablesForm({ tabOnly = false }: { tabOnly?: boolean }) {
  const [query, setQuery] = useState('');
  const variables = useMemo(
    () => (tabOnly ? THEME_VARIABLES.filter(isTabThemeVariable) : THEME_VARIABLES),
    [tabOnly],
  );
  const groups = useMemo(() => groupThemeVariables(variables, query), [variables, query]);
  return (
    <div className="grid gap-2">
      <SearchBox
        value={query}
        onChange={setQuery}
        placeholder={`Search ${variables.length} theme variables…`}
      />
      {groups.map(({ group, variables: vars }, index) => (
        <details
          key={group}
          open={Boolean(query) || tabOnly || index === 0}
          className="rounded-lg border border-border"
        >
          <summary className="cursor-pointer px-2.5 py-2 text-xs font-medium">
            {group}
            <span className="ms-1.5 text-muted-foreground">{vars.length}</span>
          </summary>
          <div className="grid gap-3 border-t border-border px-2.5 py-2.5">
            {vars.map((variable) => (
              <ThemeVariableField key={variable.name} variable={variable} />
            ))}
          </div>
        </details>
      ))}
      {groups.length === 0 ? (
        <p className="text-xs text-muted-foreground">No variables match “{query}”.</p>
      ) : null}
    </div>
  );
}
