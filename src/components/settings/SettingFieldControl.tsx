import { cn } from 'cn';
import { lazy, memo, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { formatNumericInput } from '@/lib/numeric-input/format-numeric-input';
import type { SettingField } from '@/lib/settings';
import { NumberSettingControl } from './NumberSettingControl';

// Code-split: the colour picker pulls react-colorful, only needed when a
// colour field renders.
const ColorPicker = lazy(() =>
  import('@/components/ColorPicker').then((module) => ({ default: module.ColorPicker })),
);

export const SettingFieldControl = memo(function SettingFieldControl({
  field,
  value,
  error,
  modified,
  onChange,
  onReset,
}: {
  field: SettingField;
  value: unknown;
  error?: string | undefined;
  modified: boolean;
  onChange: (key: string, value: unknown) => void;
  onReset: (key: string) => void;
}) {
  const { i18n } = useTranslation();
  const id = `setting-${field.key}`;
  const horizontal = field.type === 'boolean';

  return (
    <Field
      orientation={horizontal ? 'horizontal' : 'vertical'}
      data-invalid={Boolean(error)}
      data-setting-key={field.key}
      className="min-w-0"
    >
      {/* min-w-0 on the label column: FieldContent is flex-1 without
          it, so its min-content (long label/description) forced the
          row wider than the column and pushed the switch past the
          right padding. The raw key is not rendered under the
          description; it lives in the label tooltip (and the JSON
          view), while search still matches on it. */}
      <FieldContent className="min-w-0">
        <div className="flex items-center gap-1.5">
          <Tip content={<span className="font-mono text-[11px]">{field.key}</span>}>
            <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
          </Tip>
          {modified ? (
            <>
              <span
                role="img"
                className="size-1.5 shrink-0 rounded-full bg-primary"
                aria-label="Modified from default"
              />
              <Tip content="Reset to default">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-label={`Reset ${field.label} to default`}
                  onClick={() => onReset(field.key)}
                >
                  <RotateCcw className="size-3" />
                </Button>
              </Tip>
            </>
          ) : null}
        </div>
        {field.description ? <FieldDescription>{field.description}</FieldDescription> : null}
      </FieldContent>
      {/* Switch column never shrinks or overflows: fixed 32px switch
          stays fully inside the column's right padding. */}
      <div className={cn(horizontal ? 'ml-auto shrink-0' : 'w-full min-w-0')}>
        {renderControl(field, id, value, i18n.language, (next) => onChange(field.key, next))}
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
});

function renderControl(
  field: SettingField,
  id: string,
  value: unknown,
  locale: string,
  onChange: (value: unknown) => void,
) {
  switch (field.type) {
    case 'boolean':
      return (
        <Switch id={id} checked={value === true} onCheckedChange={(checked) => onChange(checked)} />
      );
    case 'select':
      return (
        <Select
          value={typeof value === 'string' ? value : ''}
          onValueChange={(next) => {
            if (next) onChange(next);
          }}
        >
          <SelectTrigger id={id} className="w-full">
            <SelectValue placeholder={field.placeholder ?? 'Select…'} />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    case 'multiselect': {
      const selected = Array.isArray(value) ? value.map(String) : [];
      return (
        <div className="space-y-2">
          {(field.options ?? []).map((option) => (
            <div key={option.value} className="flex items-center gap-2">
              <Checkbox
                id={`${id}-${option.value}`}
                checked={selected.includes(option.value)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? [...selected, option.value]
                      : selected.filter((entry) => entry !== option.value),
                  )
                }
              />
              <Label htmlFor={`${id}-${option.value}`}>{option.label}</Label>
            </div>
          ))}
        </div>
      );
    }
    case 'slider': {
      const numeric = typeof value === 'number' ? value : Number(field.default ?? field.min ?? 0);
      return (
        <div className="flex items-center gap-3">
          <Slider
            id={id}
            className="flex-1"
            value={[numeric]}
            min={field.min ?? 0}
            max={field.max ?? 100}
            step={field.step ?? 1}
            onValueChange={(next) => {
              const first = Array.isArray(next) ? next[0] : next;
              if (typeof first === 'number') onChange(first);
            }}
          />
          <span className="w-16 shrink-0 text-right font-mono text-sm tabular-nums">
            {formatNumericInput(numeric, { locale, step: field.step })}
            {field.unit ? ` ${field.unit}` : ''}
          </span>
        </div>
      );
    }
    case 'number':
      return <NumberSettingControl field={field} id={id} value={value} onChange={onChange} />;
    case 'color':
      return (
        <Suspense fallback={<div className="h-8 w-full rounded-md border border-border" />}>
          <ColorPicker
            id={id}
            value={typeof value === 'string' ? value : '#000000'}
            label={field.label}
            className="w-full"
            inputClassName="flex-1"
            onChange={onChange}
          />
        </Suspense>
      );
    case 'textarea':
      return (
        <Textarea
          id={id}
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'date':
      return (
        <Input
          id={id}
          type="date"
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'password':
      return (
        <Input
          id={id}
          type="password"
          autoComplete="off"
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    default:
      return (
        <Input
          id={id}
          type="text"
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}
