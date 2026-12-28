/** Structural shapes so the matcher stays testable without the schema. */
export interface SearchableSettingField {
  key: string;
  label: string;
  description?: string | undefined;
  options?: { value: string; label: string }[] | undefined;
}

export interface SearchableSettingSection {
  id: string;
  title: string;
  description?: string | undefined;
}
