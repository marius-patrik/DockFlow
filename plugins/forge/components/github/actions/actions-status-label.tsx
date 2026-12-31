import { STATUS_KEYS } from './actions-types';

/** Localised GitHub state/conclusion/status label; unknown values pass through. */
export function actionsStatusLabel(t: (key: string) => string, value: string): string {
  const key = STATUS_KEYS[value];
  return key ? t(`repository.actions.${key}`) : value;
}
