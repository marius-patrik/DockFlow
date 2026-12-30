import { availablePasteFormats } from './available-paste-formats';
import type {
  PasteFormat,
  PasteOption,
  PastePayload,
  PasteResult,
  PasteRun,
} from './clipboard-paste';
import { htmlToRuns } from './html-to-runs';
import { htmlToText } from './html-to-text';
import { rtfToText } from './rtf-to-text';

function payloadText(payload: PastePayload): string {
  if (payload.text) return payload.text;
  if (payload.html) return htmlToText(payload.html);
  if (payload.rtf) return rtfToText(payload.rtf);
  return '';
}

/**
 * Paste Special: render the payload in the chosen format under the
 * chosen paste option. Merge formatting keeps emphasis marks but
 * drops source-only styling; text-only drops every mark.
 */
export function pasteSpecial(
  payload: PastePayload,
  format: PasteFormat,
  option: PasteOption = 'keep-source',
): PasteResult {
  if (!availablePasteFormats(payload).includes(format))
    return {
      format,
      option,
      runs: [],
      refusal: `Clipboard payload has no ${format} representation.`,
    };
  if (format === 'picture' || format === 'linked-object')
    return {
      format,
      option,
      runs: [],
      object: {
        kind: format,
        reference: (format === 'picture' ? payload.picture : payload.linkedObject) ?? '',
      },
    };
  let runs: PasteRun[];
  if (format === 'formatted-text' || format === 'html')
    runs = payload.html ? htmlToRuns(payload.html) : [{ text: payloadText(payload) }];
  else runs = [{ text: payloadText(payload) }];
  if (option === 'text-only') runs = [{ text: runs.map((run) => run.text).join('') }];
  return { format, option, runs };
}
