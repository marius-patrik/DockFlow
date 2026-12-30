import {
  MARKER,
  type SlideClipboardPayload,
} from '@dockflow/plugin-slide/functions/slide-clipboard';

export function serializeClipboardPayload(payload: SlideClipboardPayload): string {
  return MARKER + JSON.stringify(payload);
}
