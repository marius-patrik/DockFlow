import {
  MARKER,
  type SlideClipboardPayload,
  slideClipboardPayloadSchema,
} from '@dockflow/plugin-slide/functions/slide-clipboard';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function parseClipboardPayload(text: string): SlideClipboardPayload | null {
  if (!text.startsWith(MARKER)) return null;
  try {
    const parsed = slideClipboardPayloadSchema.safeParse(JSON.parse(text.slice(MARKER.length)));
    return parsed.success ? parsed.data : null;
  } catch (error) {
    ignoreCaughtError(
      'parse slide clipboard payload',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}
