import { clamp } from './clamp';
import { hex } from './hex';
import { pick } from './pick';
import { slugId } from './slug-id';
import { text } from './text';
import {
  type DocumentTextObject,
  TEXT_BOX_AUTOFIT,
  TEXT_BOX_EFFECTS,
  TEXT_BOX_FILL_KINDS,
  TEXT_BOX_OUTLINE_DASHES,
  TEXT_BOX_VERTICAL_ALIGN,
  TEXT_BOX_WRAP,
  TEXT_OBJECT_KINDS,
  WORDART_TRANSFORMS,
} from './text-object-types';

export function normalizeTextObject(value: unknown): DocumentTextObject {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const kind = pick(raw.kind, TEXT_OBJECT_KINDS, 'textbox');
  return {
    id: slugId(raw.id, `${kind}-1`),
    kind,
    text: text(raw.text, kind === 'wordart' ? 'WordArt' : 'Text box', 20_000),
    widthCm: clamp(raw.widthCm, kind === 'wordart' ? 12 : 8, 0.5, 40),
    heightCm: clamp(raw.heightCm, kind === 'wordart' ? 3 : 4, 0.3, 40),
    fillKind: pick(raw.fillKind, TEXT_BOX_FILL_KINDS, kind === 'textbox' ? 'solid' : 'none'),
    fill: hex(raw.fill, '#ffffff'),
    gradientTo: hex(raw.gradientTo, '#dbeafe'),
    outline: hex(raw.outline, '#2f5597'),
    outlineWidthPt: clamp(raw.outlineWidthPt, 1, 0, 12),
    outlineDash: pick(raw.outlineDash, TEXT_BOX_OUTLINE_DASHES, 'solid'),
    effect: pick(raw.effect, TEXT_BOX_EFFECTS, 'none'),
    columns: Math.round(clamp(raw.columns, 1, 1, 4)),
    columnGapCm: clamp(raw.columnGapCm, 0.5, 0, 3),
    marginTopCm: clamp(raw.marginTopCm, 0.25, 0, 3),
    marginRightCm: clamp(raw.marginRightCm, 0.25, 0, 3),
    marginBottomCm: clamp(raw.marginBottomCm, 0.25, 0, 3),
    marginLeftCm: clamp(raw.marginLeftCm, 0.25, 0, 3),
    autofit: pick(raw.autofit, TEXT_BOX_AUTOFIT, 'none'),
    wrap: pick(raw.wrap, TEXT_BOX_WRAP, 'inline'),
    verticalAlign: pick(raw.verticalAlign, TEXT_BOX_VERTICAL_ALIGN, 'top'),
    rotation: clamp(raw.rotation, 0, -360, 360),
    fontFamily: text(raw.fontFamily, '', 100),
    fontSizePt: clamp(raw.fontSizePt, kind === 'wordart' ? 36 : 11, 6, 96),
    bold: raw.bold === true,
    italic: raw.italic === true,
    textAlign: pick(raw.textAlign, ['left', 'center', 'right', 'justify'] as const, 'left'),
    textColour: hex(raw.textColour, '#1f3864'),
    nextId: typeof raw.nextId === 'string' && raw.nextId ? slugId(raw.nextId, '') || null : null,
    previousId:
      typeof raw.previousId === 'string' && raw.previousId
        ? slugId(raw.previousId, '') || null
        : null,
    wordArtStyle: slugId(raw.wordArtStyle, 'blue-gradient'),
    transform: pick(raw.transform, WORDART_TRANSFORMS, 'none'),
    letterSpacingPt: clamp(raw.letterSpacingPt, 0, -2, 20),
    signerName: text(raw.signerName, '', 200),
    signerTitle: text(raw.signerTitle, '', 200),
    signerEmail: text(raw.signerEmail, '', 200),
    instructions: text(raw.instructions, '', 500),
    showDate: raw.showDate !== false,
    allowComments: raw.allowComments === true,
    signedName: text(raw.signedName, '', 200),
    signedAt:
      typeof raw.signedAt === 'string' && !Number.isNaN(Date.parse(raw.signedAt))
        ? new Date(raw.signedAt).toISOString()
        : null,
    objectType: slugId(raw.objectType, 'document'),
    fileName: text(raw.fileName, '', 300),
    displayAsIcon: raw.displayAsIcon === true,
    linkToFile: raw.linkToFile === true,
    content: text(raw.content, '', 50_000),
  };
}
