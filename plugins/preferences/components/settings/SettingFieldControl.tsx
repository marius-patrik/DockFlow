import { RotateCcw } from '@dockflow/lib/components/AnimatedIcon';
import { DatePicker } from '@dockflow/lib/components/DatePicker';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@dockflow/lib/components/ui/field';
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
import { Switch } from '@dockflow/lib/components/ui/switch';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { ctxAttrs } from '@dockflow/lib/context-target';
import type { SettingField } from '@dockflow/lib/settings';
import { cn } from 'cn';
import { lazy, memo, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { FontFamilyControl } from './FontFamilyControl';
import { NumberSettingControl } from './NumberSettingControl';
import { WallpaperControl } from './WallpaperControl';

// Code-split: the colour picker pulls react-colorful, only needed when a
// colour field renders.
const ColorPicker = lazy(() =>
  import('@dockflow/lib/components/ColorPicker').then((module) => ({
    default: module.ColorPicker,
  })),
);

interface ControlA11y {
  describedBy: string | undefined;
  invalid: boolean;
  selectPlaceholder: string;
  noOptions: string;
  loading: string;
  valueLabel: string;
}

export const SettingFieldControl = memo(function SettingFieldControl({
  field,
  value,
  error,
  modified,
  highlighted,
  onChange,
  onReset,
}: {
  field: SettingField;
  value: unknown;
  error?: string | undefined;
  modified: boolean;
  highlighted?: boolean;
  onChange: (key: string, value: unknown) => void;
  onReset: (key: string) => void;
}) {
  const { t } = useTranslation();
  const id = `setting-${field.key}`;
  const labelId = `${id}-label`;
  const descriptionId = field.description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined;
  const horizontal = field.type === 'boolean';
  // A multiselect has no single control for the label to point at; the
  // group is named by the label instead (see renderControl).
  const grouped = field.type === 'multiselect';

  return (
    <Field
      orientation={horizontal ? 'horizontal' : 'vertical'}
      data-invalid={Boolean(error)}
      data-setting-key={field.key}
      {...ctxAttrs('setting', { key: field.key, label: field.label })}
      data-search-active={highlighted || undefined}
      className={cn(
        'min-w-0 scroll-mt-4 rounded-md',
        highlighted && 'bg-accent/40 ring-2 ring-ring/70',
      )}
    >
      {/* min-w-0 on the label column: FieldContent is flex-1 without
          it, so its min-content (long label/description) forced the
          row wider than the column and pushed the switch past the
          right padding. The raw key is not rendered under the
          description; it lives in the label tooltip (and the JSON
          view), while search still matches on it. */}
      <FieldContent className="min-w-0">
        <div className="flex items-center gap-1.5">
          <Tip content={<span className="font-mono text-caption">{field.key}</span>}>
            <FieldLabel id={labelId} htmlFor={grouped ? undefined : id}>
              {field.label}
            </FieldLabel>
          </Tip>
          {modified ? (
            <>
              <span
                role="img"
                className="size-1.5 shrink-0 rounded-full bg-primary"
                aria-label={t('settingsForm.modifiedFromDefault', {
                  defaultValue: 'Modified from default',
                })}
              />
              <Tip content={t('settingsForm.resetToDefault', { defaultValue: 'Reset to default' })}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6 shrink-0 text-muted-foreground"
                  aria-label={t('settingsForm.resetFieldToDefault', {
                    label: field.label,
                    defaultValue: 'Reset {{label}} to default',
                  })}
                  onClick={() => onReset(field.key)}
                >
                  <RotateCcw className="size-3" />
                </Button>
              </Tip>
            </>
          ) : null}
        </div>
        {field.description ? (
          <FieldDescription id={descriptionId}>{field.description}</FieldDescription>
        ) : null}
        {field.feedbackUrl ? (
          <a
            href={field.feedbackUrl}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-primary underline-offset-4 hover:underline"
          >
            {t('settingsForm.feedback', { defaultValue: 'Give feedback on this feature' })}
          </a>
        ) : null}
      </FieldContent>
      {/* Switch column never shrinks or overflows: fixed 32px switch
          stays fully inside the column's right padding. */}
      <div className={cn(horizontal ? 'ms-auto shrink-0' : 'w-full min-w-0')}>
        {renderControl(field, id, labelId, value, (next) => onChange(field.key, next), onChange, {
          describedBy,
          invalid: Boolean(error),
          selectPlaceholder: t('settingsForm.selectPlaceholder', { defaultValue: 'Select…' }),
          noOptions: t('settingsForm.noOptions', { defaultValue: 'No options available.' }),
          loading: t('settingsForm.loadingControl', { defaultValue: 'Loading…' }),
          valueLabel: t('settingsForm.valueFor', {
            label: field.label,
            defaultValue: '{{label}} value',
          }),
        })}
      </div>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </Field>
  );
});

function renderControl(
  field: SettingField,
  id: string,
  labelId: string,
  value: unknown,
  onChange: (value: unknown) => void,
  onChangeKey: (key: string, value: unknown) => void,
  a11y: ControlA11y,
) {
  const aria = {
    'aria-describedby': a11y.describedBy,
    'aria-invalid': a11y.invalid || undefined,
    'aria-required': field.required || undefined,
  } as const;
  switch (field.type) {
    case 'boolean':
      return (
        <Switch
          id={id}
          {...aria}
          checked={value === true}
          onCheckedChange={(checked) => onChange(checked)}
        />
      );
    case 'select': {
      const options = field.options ?? [];
      return (
        <Select
          value={typeof value === 'string' ? value : ''}
          disabled={options.length === 0}
          onValueChange={(next) => {
            // An empty-string option is a real choice, not "no change".
            if (next !== null && next !== undefined) onChange(next);
          }}
        >
          <SelectTrigger id={id} className="w-full" {...aria}>
            <SelectValue
              placeholder={
                options.length === 0
                  ? a11y.noOptions
                  : (field.placeholder ?? a11y.selectPlaceholder)
              }
            />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    case 'multiselect': {
      const selected = Array.isArray(value) ? value.map(String) : [];
      const options = field.options ?? [];
      if (options.length === 0) {
        return <p className="text-sm text-muted-foreground">{a11y.noOptions}</p>;
      }
      return (
        <fieldset
          aria-labelledby={labelId}
          aria-describedby={a11y.describedBy}
          aria-invalid={a11y.invalid || undefined}
          className="min-w-0 space-y-2"
        >
          {options.map((option) => (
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
        </fieldset>
      );
    }
    case 'slider': {
      const parsed = typeof value === 'number' ? value : Number(field.default ?? field.min ?? 0);
      const numeric = Number.isFinite(parsed) ? parsed : (field.min ?? 0);
      return (
        <div className="flex items-center gap-3">
          <Slider
            id={id}
            className="min-w-0 flex-1"
            aria-label={field.label}
            {...aria}
            value={[numeric]}
            min={field.min ?? 0}
            max={field.max ?? 100}
            step={field.step ?? 1}
            onValueChange={(next) => {
              const first = Array.isArray(next) ? next[0] : next;
              if (typeof first === 'number') onChange(first);
            }}
          />
          {/* The value is typeable, not just draggable: precise
              adjustment goes through the same numeric input (draft,
              clamp/snap, unit conversion) as number fields. */}
          <div className="w-28 shrink-0">
            <NumberSettingControl
              field={field}
              id={`${id}-value`}
              value={numeric}
              onChange={onChange}
              ariaLabel={a11y.valueLabel}
              describedBy={a11y.describedBy}
              invalid={a11y.invalid}
            />
          </div>
        </div>
      );
    }
    case 'number':
      return (
        <NumberSettingControl
          field={field}
          id={id}
          value={value}
          onChange={onChange}
          describedBy={a11y.describedBy}
          invalid={a11y.invalid}
        />
      );
    case 'color':
      return (
        <Suspense
          fallback={
            <div
              role="status"
              aria-busy="true"
              aria-label={a11y.loading}
              className="h-8 w-full rounded-md border border-border"
            />
          }
        >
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
    case 'wallpaper':
      return (
        <WallpaperControl
          id={id}
          value={value}
          describedBy={a11y.describedBy}
          invalid={a11y.invalid}
          onChange={onChange}
          onSelectWallpaper={(choice) => onChangeKey('appearance.wallpaper', choice)}
        />
      );
    case 'font':
      return (
        <FontFamilyControl
          id={id}
          value={value}
          describedBy={a11y.describedBy}
          invalid={a11y.invalid}
          onChange={onChange}
        />
      );
    case 'textarea':
      return (
        <Textarea
          id={id}
          name={field.key}
          required={field.required}
          {...aria}
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'date':
      return (
        <DatePicker
          id={id}
          label={field.label}
          required={field.required}
          ariaDescribedBy={a11y.describedBy}
          ariaInvalid={a11y.invalid}
          value={typeof value === 'string' ? value : ''}
          onChange={onChange}
        />
      );
    case 'password':
      return (
        <Input
          id={id}
          name={field.key}
          type="password"
          autoComplete="off"
          required={field.required}
          {...aria}
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    default:
      return (
        <Input
          id={id}
          name={field.key}
          type="text"
          required={field.required}
          {...aria}
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}
