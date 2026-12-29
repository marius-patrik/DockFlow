/** Section owning a setting field key, so any surface can deep-link to
 * Preferences with only the key it owns (UX §15: deep links from the
 * surface a setting affects). Unknown keys resolve to null and the
 * panel falls back to searching for the key. */
export function resolveSettingsFieldSection(
  sections: readonly { id: string; fields: readonly { key: string }[] }[],
  fieldKey: string,
): string | null {
  for (const section of sections) {
    if (section.fields.some((field) => field.key === fieldKey)) return section.id;
  }
  return null;
}
