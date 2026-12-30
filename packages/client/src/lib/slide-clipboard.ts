import { z } from 'zod';
import {
  type SlideDeck,
  type SlideShape,
  slideSchema,
  slideShapeSchema,
  slideThemeSchema,
} from './slide-model';

/** Slide clipboard engine (PowerPoint Home §2.1): payloads, Paste
 * Special modes, Format Painter, copy-as-picture and pane history.
 * Pure and shared by the panel and the server `presentations.paste`
 * procedure, so paste processing is identical everywhere. */

export const slideClipboardPayloadSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('shapes'),
    shapes: z.array(slideShapeSchema).min(1).max(500),
    theme: slideThemeSchema.prefault({}),
  }),
  z.object({
    kind: z.literal('slides'),
    slides: z.array(slideSchema).min(1).max(500),
    theme: slideThemeSchema.prefault({}),
  }),
  z.object({ kind: z.literal('text'), text: z.string().max(100_000) }),
]);

export type SlideClipboardPayload = z.infer<typeof slideClipboardPayloadSchema>;

export type PasteMode = 'keep-source' | 'destination-theme' | 'picture' | 'unformatted-text';

export const PASTE_MODES: PasteMode[] = [
  'keep-source',
  'destination-theme',
  'picture',
  'unformatted-text',
];

export const MARKER = 'dockflow-slide-clipboard:';

export interface PasteResult {
  deck: SlideDeck;
  slideIndex: number;
  selectedShapeId: string | null;
}

/** Format Painter: the formatting half of a shape. */
export type SlideFormatPaint = Pick<
  SlideShape,
  | 'fontFamily'
  | 'fontSize'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'baseline'
  | 'baselineOffsetPct'
  | 'highlight'
  | 'charSpacingPt'
  | 'caps'
  | 'equalizeHeight'
  | 'textShadow'
  | 'textOutline'
  | 'textGlow'
  | 'textReflection'
  | 'textRotation3d'
  | 'kerning'
  | 'ligatures'
  | 'numberForm'
  | 'numberSpacing'
  | 'stylisticSet'
  | 'lineHeight'
  | 'color'
  | 'fill'
  | 'lineColor'
  | 'lineWidth'
  | 'dash'
  | 'opacity'
  | 'align'
  | 'valign'
>;

export const CLIPBOARD_HISTORY_LIMIT = 24;
