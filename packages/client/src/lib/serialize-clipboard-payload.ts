import { MARKER, type SlideClipboardPayload } from './slide-clipboard';

export function serializeClipboardPayload(payload: SlideClipboardPayload): string {
  return MARKER + JSON.stringify(payload);
}
