import { writeClipboardText } from '@dockflow/lib/clipboard/write-clipboard-text';
import { Button } from '@dockflow/lib/components/ui/button';
import { FieldGroup, FieldLegend, FieldSet } from '@dockflow/lib/components/ui/field';
import { Separator } from '@dockflow/lib/components/ui/separator';
import { useContextActions } from '@dockflow/lib/context-target';
import type { SettingsValues } from '@dockflow/lib/settings';
import { buildSettingContextActions } from '@dockflow/lib/settings/build-setting-context-actions';
import type { SETTINGS_SCHEMA } from '@dockflow/lib/settings-schema';
import { useTranslation } from 'react-i18next';
import { EditorSettingsPreview } from './EditorSettingsPreview';
import { SettingFieldControl } from './SettingFieldControl';

type SettingsSection = (typeof SETTINGS_SCHEMA.sections)[number];

/** Schema-driven settings form: sections of field controls, or the no-matches state. */
export function SettingsForm({
  sections,
  values,
  errors,
  search,
  isModified,
  onChange,
  onReset,
  onClearSearch,
  activeResultKey,
}: {
  sections: SettingsSection[];
  values: SettingsValues;
  errors: Record<string, string | undefined>;
  search: string;
  isModified: (key: string) => boolean;
  onChange: (key: string, value: unknown) => void;
  onReset: (key: string) => void;
  onClearSearch: () => void;
  activeResultKey?: string | null;
}) {
  const { t } = useTranslation();
  // Context-menu leg of every setting (UX §2 three ways): right-click a
  // setting row to reset it or copy its key, wherever the form renders
  // (Preferences and Appearance share this form).
  useContextActions(['setting'], (target) => {
    const key = target.payload.key;
    if (!key) return null;
    return buildSettingContextActions({
      key,
      modified: isModified(key),
      resetLabel: t('settingsForm.resetToDefault', { defaultValue: 'Reset to default' }),
      alreadyDefaultLabel: t('settingsForm.alreadyDefault', {
        defaultValue: 'Already at the default value',
      }),
      copyKeyLabel: t('settingsForm.copySettingKey', { defaultValue: 'Copy setting key' }),
      onReset,
      onCopyKey: (settingKey) => void writeClipboardText(settingKey),
    });
  });
  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
      {/* w-full + min-w-0 + box-border: the column never exceeds
          the scroll viewport, so the right padding (matching
          the left) always stays inside it instead of the switch
          column being pushed past the right edge. max-w-5xl left-anchored (no mx-auto: Preferences content
          aligns to the nav edge like every other panel) +
          two-column field grid on wide panels so the content
          fills the panel instead of leaving a right void;
          pb-10 keeps the last row fully clear of the bottom
          edge at max scroll. */}
      <div className="box-border w-full min-w-0 max-w-5xl space-y-8 px-6 pt-5 pb-10">
        {sections.length === 0 ? (
          <div role="status" className="flex flex-col items-start gap-2 py-10">
            <p className="text-sm font-medium">
              {t('settingsForm.noMatches', {
                search,
                defaultValue: 'No settings match “{{search}}”.',
              })}
            </p>
            <p className="text-sm text-muted-foreground">
              {t('settingsForm.noMatchesHint', {
                defaultValue: 'Try a different term, or clear the search.',
              })}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={onClearSearch}>
              {t('settingsForm.clearSearch', { defaultValue: 'Clear search' })}
            </Button>
          </div>
        ) : null}
        {sections.map((section, sectionIndex) => (
          /* min-w-0: a <fieldset> defaults to min-inline-size:
             min-content, so one long unbreakable field key made
             the whole section wider than the padded column and
             clipped the switches at the right edge. The legend is
             the fieldset's first child (not wrapped in a div) so
             assistive tech names the group from it. */
          <FieldSet
            key={section.id}
            className="min-w-0"
            aria-describedby={section.description ? `setting-section-${section.id}` : undefined}
          >
            <FieldLegend data-heading="3" className="mb-0">
              {section.title}
            </FieldLegend>
            {section.description ? (
              <p
                id={`setting-section-${section.id}`}
                data-prose
                className="mt-1 text-sm leading-ui text-muted-foreground"
              >
                {section.description}
              </p>
            ) : null}
            {/* Two columns once the viewport is wide enough for
                ~26rem columns; minmax(0,1fr) so a long label or
                control can never widen a column past the panel. */}
            <FieldGroup className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start items-start gap-x-10 gap-y-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              {section.fields.map((field) => (
                <SettingFieldControl
                  key={field.key}
                  field={field}
                  value={values[field.key]}
                  error={errors[field.key]}
                  modified={isModified(field.key)}
                  highlighted={field.key === activeResultKey}
                  onChange={onChange}
                  onReset={onReset}
                />
              ))}
            </FieldGroup>
            {section.id === 'editor' ? <EditorSettingsPreview values={values} /> : null}
            {/* Separator only between sections: the canonical Separator
                (--menu-separator-height/colour tokens) divides content,
                so after the last visible section it was a dangling
                hairline with nothing below it. Search-filtered lists
                follow the same rule via the rendered index. */}
            {sectionIndex < sections.length - 1 ? <Separator /> : null}
          </FieldSet>
        ))}
      </div>
    </div>
  );
}
