/** Structural shapes so the matcher stays testable without the schema. */
export interface SearchableSettingField {
  key: string;
  label: string;
  description?: string;
  options?: { value: string; label: string }[];
}

export interface SearchableSettingSection {
  id: string;
  title: string;
  description?: string;
}
