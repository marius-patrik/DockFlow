/**
 * A value of a setting that weakens a protection. Entering `when` from
 * any other value asks for confirmation with the `consequence` copy
 * first (.agents/requirements/ux-phase9.md); leaving it never asks. Declared in
 * settings.yaml as a field's `danger` block.
 */
export interface SettingDanger {
  when: boolean | number;
  consequence: string;
}
