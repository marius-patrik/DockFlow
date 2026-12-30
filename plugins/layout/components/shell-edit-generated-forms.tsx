import { useResolvedTheme } from '../../../packages/lib/src/shell-host/use-resolved-theme';
/**
 * Generated forms for shell layout edit mode: every settings-schema
 * field and every registered theme variable, rendered from the schema
 * so new entries are editable with no editor code change.
 * Contract: .agents/requirements/layout-edit-everything.md
 */

import { RotateCcw } from '@dockflow/lib/components/AnimatedIcon';
import { useResolvedTheme } from '@dockflow/lib/shell-host/use-resolved-theme';
import { useMemo, useState } from 'react';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { filterSettingSections } from '@/lib/filter-setting-sections';
import { generatedFieldControlKind } from '@/lib/generated-field-control-kind';
import { groupThemeVariables } from '@/lib/group-theme-variables';
import { isTabThemeVariable } from '@/lib/is-tab-theme-variable';
import { parseThemeOverrides } from '@/lib/parse-theme-overrides';
import type { SettingField } from '@/lib/settings';
import { SETTINGS_SCHEMA } from '@/lib/settings-schema';
import { tabSettingFields } from '@/lib/tab-setting-fields';
import type { ThemeVariable } from '@/lib/theme';
import { THEME_VARIABLES } from '@/lib/theme-registry';
import { themeValue } from '@/lib/theme-value';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';

/** One settings-schema field as a form control (all field types). */
function settingFieldControl(
  field: SettingField,
  value: unknown,
  set: (next: unknown) => void,
): React.ReactNode {
  let control: React.ReactNode;
  const kind = generatedFieldControlKind(field);
  if (kind === 'boolean') {
    control = (
      <input
        type="checkbox"
        className="size-4 accent-primary"
        checked={Boolean(value ?? field.default)}
        onChange={(event) => set(event.target.checked)}
        aria-label={field.label}
      />
    );
  } else if (kind === 'select' && field.options) {
    control = (
      <Select value={String(value ?? field.default ?? '')} onValueChange={set}>
        <SelectTrigger className="h-8 w-full text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {field.options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  } else if (kind === 'multiselect' && field.options) {
    const selected = Array.isArray(value) ? (value as string[]) : [];
    control = (
      <div className="flex flex-wrap gap-1">
        {field.options.map((option) => {
          const active = selected.includes(option.value);
          return (
            <Button
              variant="default"
              size="default"
              key={option.value}
              type="button"
              aria-pressed={active}
              className={`rounded-full border px-2 py-0.5 text-caption ${
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border text-muted-foreground hover:text-foreground'
              }`}
              onClick={() =>
                set(
                  active
                    ? selected.filter((entry) => entry !== option.value)
                    : [...selected, option.value],
                )
              }
            >
              {option.label}
            </Button>
          );
        })}
      </div>
    );
  } else if (kind === 'color') {
    control = (
      <ColorPicker
        value={typeof value === 'string' ? value : 'transparent'}
        onChange={set}
        label={field.label}
      />
    );
  } else if (kind === 'number') {
    const numeric = typeof value === 'number' ? value : Number(field.default ?? 0);
    control = (
      <div className="flex items-center gap-2">
        {field.type === 'slider' && field.min !== undefined && field.max !== undefined ? (
          <Slider
            className="flex-1"
            value={[numeric]}
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            onValueChange={(next) => set(Array.isArray(next) ? next[0] : next)}
          />
        ) : null}
        <NumericInput
          id={`layout-setting-${field.key}`}
          className="h-8 w-24 px-1.5 text-xs"
          value={numeric}
          min={field.min}
          max={field.max}
          step={field.step}
          unit={field.unit}
          aria-label={field.label}
          onChange={set}
        />
      </div>
    );
  } else if (kind === 'textarea') {
    control = (
      <Textarea
        className="min-h-16 text-xs"
        value={typeof value === 'string' ? value : ''}
        placeholder={field.placeholder}
        aria-label={field.label}
        onChange={(event) => set(event.target.value)}
      />
    );
  } else {
    control = (
      <Input
        className="h-8 text-xs"
        value={typeof value === 'string' ? value : value == null ? '' : String(value)}
        placeholder={field.placeholder}
        aria-label={field.label}
        onChange={(event) => set(event.target.value)}
      />
    );
  }

  return control;
}

export function GeneratedSettingField({ field }: { field: SettingField }) {
  const value = useSetting<unknown>(field.key);
  const set = (next: unknown) => updateSettingsValues({ [field.key]: next });
  const isDefault = JSON.stringify(value ?? field.default) === JSON.stringify(field.default);
  const control = settingFieldControl(field, value, set);
  return (
    <div className="grid gap-1" data-setting-field={field.key}>
      <div className="flex items-center gap-1">
        <Label className="min-w-0 flex-1 truncate text-xs" title={field.key}>
          {field.label}
        </Label>
        {!isDefault ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-6 shrink-0"
            aria-label={`Reset ${field.label} to default`}
            onClick={() => set(field.default)}
          >
            <RotateCcw className="size-3" />
          </Button>
        ) : null}
      </div>
      {control}
      {field.description ? (
        <p className="text-caption leading-ui text-muted-foreground">{field.description}</p>
      ) : null}
    </div>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <Input
      className="h-8 text-xs"
      value={value}
      placeholder={placeholder}
      aria-label={placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** Every field in settings.json, grouped by section, searchable. */
export function AllSettingsForm() {
  const [query, setQuery] = useState('');
  const sections = useMemo(() => filterSettingSections(SETTINGS_SCHEMA.sections, query), [query]);
  const total = SETTINGS_SCHEMA.sections.reduce((sum, s) => sum + s.fields.length, 0);
  return (
    <div className="grid gap-2">
      <SearchBox value={query} onChange={setQuery} placeholder={`Search all ${total} settings…`} />
      {sections.map((section, index) => (
        <details
          key={section.id}
          open={Boolean(query) || index === 0}
          className="rounded-lg border border-border"
        >
          <summary className="cursor-pointer px-2.5 py-2 text-xs font-medium">
            {section.title}
            <span className="ms-1.5 text-muted-foreground">{section.fields.length}</span>
          </summary>
          <div className="grid gap-3 border-t border-border px-2.5 py-2.5">
            {section.fields.map((field) => (
              <GeneratedSettingField key={field.key} field={field} />
            ))}
          </div>
        </details>
      ))}
      {sections.length === 0 ? (
        <p className="text-xs text-muted-foreground">No settings match “{query}”.</p>
      ) : null}
    </div>
  );
}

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

/** Tab-bar inspector: generated tab settings + tab theme variables. */
export function TabBarInspector() {
  const fields = useMemo(() => tabSettingFields(SETTINGS_SCHEMA.sections), []);
  return (
    <div className="grid gap-3">
      <div>
        <p className="text-sm font-medium">Tab bar</p>
        <p className="text-caption text-muted-foreground">
          Every tab setting and tab theme variable, generated from the schema.
        </p>
      </div>
      <div className="grid gap-3">
        {fields.map((field) => (
          <GeneratedSettingField key={field.key} field={field} />
        ))}
      </div>
      <ThemeVariablesForm tabOnly />
    </div>
  );
}
