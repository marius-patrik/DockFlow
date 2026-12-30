import { registrations } from './toolbar-focus';
import { emit } from './toolbar-focus-emit';

export function removeToolbarFocus(instanceKey: string): void {
  if (registrations.delete(instanceKey)) emit();
}
