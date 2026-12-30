import { RotateCcw } from '@dockflow/lib/components/AnimatedIcon';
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
} from '@dockflow/lib/components/ui/select';
import { Slider } from '@dockflow/lib/components/ui/slider';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { generatedFieldControlKind } from '@dockflow/lib/layout-edit-forms';
import type { SettingField } from '@dockflow/lib/settings';
import { updateSettingsValues, useSetting } from '@dockflow/lib/settings';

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
