import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@dockflow/lib/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@dockflow/lib/components/ui/select';
import { MONO_FONT_OPTIONS } from '../../functions/font-picker/mono-font-options';
import { resolveFontPicker } from '../../functions/font-picker/resolve-font-picker';

/** Font picker for `font` settings (UX checklist §5): theme default,
 *  curated monospace stacks (each option rendered in its own font),
 *  or a custom stack typed by hand. A preview line always shows the
 *  effective stack, including ligature pairs and confusable glyphs. */
export function FontFamilyControl({
  id,
  value,
  describedBy,
  invalid,
  onChange,
}: {
  id: string;
  value: unknown;
  describedBy: string | undefined;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const state = resolveFontPicker(value);
  // Choosing "Custom" before typing must not write a placeholder stack
  // into the setting; the custom field opens locally and only real
  // text commits.
  const [customOpen, setCustomOpen] = useState(false);
  const showCustom = state.kind === 'custom' || customOpen;
  const selected = showCustom && state.kind !== 'curated' ? 'custom' : state.selected;

  return (
    <div className="min-w-0 space-y-2">
      <Select
        value={selected}
        onValueChange={(next) => {
          if (next === null || next === undefined) return;
          if (next === 'custom') {
            setCustomOpen(true);
            return;
          }
          setCustomOpen(false);
          onChange(next);
        }}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
        >
          <SelectValue placeholder={t('fontPicker.themeDefault')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">{t('fontPicker.themeDefault')}</SelectItem>
          {MONO_FONT_OPTIONS.map((option) => (
            <SelectItem key={option.stack} value={option.stack}>
              <span style={{ fontFamily: option.stack }}>{option.label}</span>
            </SelectItem>
          ))}
          <SelectItem value="custom">{t('fontPicker.custom')}</SelectItem>
        </SelectContent>
      </Select>
      {showCustom ? (
        <Input
          id={`${id}-custom`}
          aria-label={t('fontPicker.customLabel')}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          value={state.kind === 'custom' ? state.previewFamily : ''}
          placeholder={t('fontPicker.customPlaceholder')}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : null}
      <p
        data-font-preview
        className="truncate rounded-md border border-border bg-muted/40 px-2 py-1.5 text-sm"
        style={{ fontFamily: state.previewFamily }}
      >
        {'const dockflow = () => 0O1lI => != ==='}
      </p>
    </div>
  );
}
