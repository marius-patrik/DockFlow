import { MARKER, type SlideClipboardPayload } from '@dockflow/lib/slide/slide-clipboard';

export function serializeClipboardPayload(payload: SlideClipboardPayload): string {
  return MARKER + JSON.stringify(payload);
}
