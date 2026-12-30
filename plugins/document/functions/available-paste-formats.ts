import type { PasteFormat, PastePayload } from './clipboard-paste';

/** Formats a payload can actually supply, in Word's menu order. */
export function availablePasteFormats(payload: PastePayload): PasteFormat[] {
  const formats: PasteFormat[] = [];
  if (payload.html) formats.push('formatted-text', 'html');
  if (payload.rtf) formats.push('rtf');
  if (payload.text || payload.html || payload.rtf) formats.push('unformatted-text');
  if (payload.picture) formats.push('picture');
  if (payload.linkedObject) formats.push('linked-object');
  return formats;
}
