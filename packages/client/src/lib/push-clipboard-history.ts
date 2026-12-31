import {
  CLIPBOARD_HISTORY_LIMIT,
  type SlideClipboardPayload,
} from '@dockflow/plugin-slide/functions/slide-clipboard';
import { serializeClipboardPayload } from './serialize-clipboard-payload';

/** Newest first, exact duplicates collapse, capped like the Office pane. */
export function pushClipboardHistory(
  history: SlideClipboardPayload[],
  payload: SlideClipboardPayload,
): SlideClipboardPayload[] {
  const key = serializeClipboardPayload(payload);
  return [payload, ...history.filter((item) => serializeClipboardPayload(item) !== key)].slice(
    0,
    CLIPBOARD_HISTORY_LIMIT,
  );
}
