import type { SettingDanger } from './setting-danger';

/**
 * Decide whether a settings change needs a consequence confirmation
 * (.agents/requirements/ux-phase9.md). A field opts in via `danger: { when,
 * consequence }` in settings.yaml; only *entering* the dangerous value
 * prompts — leaving it, re-applying it, or changing a field without a
 * danger block never does.
 */
export function dangerousSettingChange(
  field: { danger?: SettingDanger | undefined },
  previous: unknown,
  next: unknown,
): SettingDanger | null {
  if (!field.danger) return null;
  if (previous === next) return null;
  return next === field.danger.when ? field.danger : null;
}
