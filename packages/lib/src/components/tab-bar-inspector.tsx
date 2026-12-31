import { GeneratedSettingField } from '@dockflow/lib/components/generated-setting-field';
import { ThemeVariablesForm } from '@dockflow/lib/components/theme-variables-form';
import { SETTINGS_SCHEMA } from '@dockflow/lib/settings-schema';
import { tabSettingFields } from '@dockflow/lib/tab-setting-fields';
import { useMemo } from 'react';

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
