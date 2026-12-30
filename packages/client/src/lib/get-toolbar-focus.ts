import { type FocusRegistration, registrations, type ToolbarFocus } from './toolbar-focus';

/** The current focused target, or null. Panel filtering is the caller's. */
export function getToolbarFocus(): ToolbarFocus | null {
  let current: FocusRegistration | null = null;
  for (const registration of registrations.values()) {
    if (!current || registration.seq > current.seq) current = registration;
  }
  return current?.focus ?? null;
}
