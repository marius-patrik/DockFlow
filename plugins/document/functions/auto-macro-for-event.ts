import { type DocumentEvent, EVENT_AUTO_MACRO } from './macros';

export function autoMacroForEvent(event: DocumentEvent): string {
  return EVENT_AUTO_MACRO[event];
}
