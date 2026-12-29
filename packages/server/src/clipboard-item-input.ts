import { z } from 'zod';

/**
 * Clipboard item input with payload caps (code-review High 8/13):
 * text/html 256 KB each, image data URL ~1.5 MB, and a combined
 * text+html+image cap so one item cannot stack all three maxima.
 */
const MAX_TEXT = 256 * 1024;
const MAX_IMAGE = 1_500_000;
export const MAX_CLIPBOARD_ITEM_BYTES = 2_000_000;

export const clipboardItemInput = z
  .object({
    kind: z.enum(['text', 'html', 'image', 'files']),
    text: z.string().max(MAX_TEXT).nullable().optional(),
    html: z.string().max(MAX_TEXT).nullable().optional(),
    imageDataUrl: z.string().max(MAX_IMAGE).nullable().optional(),
    preview: z.string().max(500).default(''),
    source: z.string().max(200).nullable().optional(),
    pinned: z.boolean().default(false),
    hash: z.string().min(1).max(128),
  })
  .refine(
    (item) =>
      (item.text?.length ?? 0) + (item.html?.length ?? 0) + (item.imageDataUrl?.length ?? 0) <=
      MAX_CLIPBOARD_ITEM_BYTES,
    { message: 'Clipboard item payload too large' },
  );
