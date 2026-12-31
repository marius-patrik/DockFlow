export const TEXT_OBJECT_KINDS = ['textbox', 'wordart', 'signature', 'object'] as const;

export type TextObjectKind = (typeof TEXT_OBJECT_KINDS)[number];

export const TEXT_BOX_FILL_KINDS = ['none', 'solid', 'gradient'] as const;

export const TEXT_BOX_OUTLINE_DASHES = ['solid', 'dashed', 'dotted', 'double'] as const;

export const TEXT_BOX_EFFECTS = [
  'none',
  'shadow',
  'glow',
  'soft-edge',
  'reflection',
  'bevel',
] as const;

export const TEXT_BOX_AUTOFIT = ['none', 'shape', 'text'] as const;

export const TEXT_BOX_WRAP = [
  'inline',
  'square',
  'tight',
  'through',
  'top-bottom',
  'behind',
  'in-front',
] as const;

export const TEXT_BOX_VERTICAL_ALIGN = ['top', 'middle', 'bottom'] as const;

export const WORDART_TRANSFORMS = [
  'none',
  'arch-up',
  'arch-down',
  'wave',
  'chevron',
  'circle',
  'triangle',
  'slant-up',
  'slant-down',
  'fade',
] as const;

export type WordArtTransform = (typeof WORDART_TRANSFORMS)[number];

export interface DocumentTextObject {
  id: string;
  kind: TextObjectKind;
  text: string;
  widthCm: number;
  heightCm: number;
  fillKind: (typeof TEXT_BOX_FILL_KINDS)[number];
  fill: string;
  gradientTo: string;
  outline: string;
  outlineWidthPt: number;
  outlineDash: (typeof TEXT_BOX_OUTLINE_DASHES)[number];
  effect: (typeof TEXT_BOX_EFFECTS)[number];
  columns: number;
  columnGapCm: number;
  marginTopCm: number;
  marginRightCm: number;
  marginBottomCm: number;
  marginLeftCm: number;
  autofit: (typeof TEXT_BOX_AUTOFIT)[number];
  wrap: (typeof TEXT_BOX_WRAP)[number];
  verticalAlign: (typeof TEXT_BOX_VERTICAL_ALIGN)[number];
  rotation: number;
  fontFamily: string;
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  textAlign: 'left' | 'center' | 'right' | 'justify';
  textColour: string;
  nextId: string | null;
  previousId: string | null;
  wordArtStyle: string;
  transform: WordArtTransform;
  letterSpacingPt: number;
  signerName: string;
  signerTitle: string;
  signerEmail: string;
  instructions: string;
  showDate: boolean;
  allowComments: boolean;
  signedName: string;
  signedAt: string | null;
  objectType: string;
  fileName: string;
  displayAsIcon: boolean;
  linkToFile: boolean;
  content: string;
}

export interface TextBoxGalleryEntry {
  id: string;
  label: string;
  object: Partial<DocumentTextObject>;
}

export const TEXT_BOX_GALLERY: TextBoxGalleryEntry[] = [
  {
    id: 'simple',
    label: 'Simple text box',
    object: { text: 'Simple text box', fill: '#ffffff', outline: '#2f5597' },
  },
  {
    id: 'sidebar',
    label: 'Sidebar',
    object: {
      text: 'Sidebar\nAdd a short note here.',
      widthCm: 6,
      heightCm: 9,
      fill: '#ddebf7',
      outline: '#2f5597',
      effect: 'shadow',
    },
  },
  {
    id: 'quote',
    label: 'Quote',
    object: {
      text: '“A memorable quote.”',
      widthCm: 10,
      heightCm: 3,
      fillKind: 'none',
      outlineWidthPt: 0,
      italic: true,
      fontSizePt: 16,
      textAlign: 'center',
      textColour: '#404040',
    },
  },
  {
    id: 'title',
    label: 'Title',
    object: {
      text: 'Title',
      widthCm: 14,
      heightCm: 2,
      fillKind: 'gradient',
      fill: '#2f5597',
      gradientTo: '#5b9bd5',
      outlineWidthPt: 0,
      bold: true,
      fontSizePt: 24,
      textAlign: 'center',
      textColour: '#ffffff',
      verticalAlign: 'middle',
    },
  },
  {
    id: 'caption',
    label: 'Caption',
    object: {
      text: 'Figure 1: caption',
      widthCm: 10,
      heightCm: 1.2,
      fillKind: 'none',
      outlineWidthPt: 0,
      fontSizePt: 9,
      textAlign: 'center',
      textColour: '#595959',
    },
  },
  {
    id: 'callout',
    label: 'Callout',
    object: {
      text: 'Important!',
      widthCm: 6,
      heightCm: 2.5,
      fill: '#fff2cc',
      outline: '#bf8f00',
      effect: 'shadow',
      bold: true,
      textAlign: 'center',
      verticalAlign: 'middle',
    },
  },
  {
    id: 'two-column',
    label: 'Two columns',
    object: {
      text: 'Column text flows from the first column into the second as you type.',
      widthCm: 14,
      heightCm: 6,
      columns: 2,
      fill: '#f2f2f2',
      outline: '#a6a6a6',
    },
  },
];

export interface WordArtStyle {
  id: string;
  label: string;
  object: Partial<DocumentTextObject>;
}

export const WORDART_GALLERY: WordArtStyle[] = [
  {
    id: 'blue-gradient',
    label: 'Blue gradient',
    object: { fillKind: 'gradient', fill: '#2f5597', gradientTo: '#5b9bd5', outline: '#1f3864' },
  },
  {
    id: 'orange-gradient',
    label: 'Orange gradient',
    object: { fillKind: 'gradient', fill: '#ed7d31', gradientTo: '#ffc000', outline: '#7b2d0e' },
  },
  {
    id: 'green-solid',
    label: 'Green solid',
    object: { fillKind: 'solid', fill: '#548235', gradientTo: '#548235', outline: '#375623' },
  },
  {
    id: 'purple-glow',
    label: 'Purple glow',
    object: {
      fillKind: 'gradient',
      fill: '#7030a0',
      gradientTo: '#b4a7d6',
      outline: '#3f1d5c',
      effect: 'glow',
    },
  },
  {
    id: 'black-outline',
    label: 'Black outline',
    object: { fillKind: 'none', fill: '#ffffff', gradientTo: '#ffffff', outline: '#000000' },
  },
  {
    id: 'red-shadow',
    label: 'Red shadow',
    object: {
      fillKind: 'solid',
      fill: '#c00000',
      gradientTo: '#c00000',
      outline: '#600000',
      effect: 'shadow',
    },
  },
  {
    id: 'gold-bevel',
    label: 'Gold bevel',
    object: {
      fillKind: 'gradient',
      fill: '#bf8f00',
      gradientTo: '#ffe699',
      outline: '#7f6000',
      effect: 'bevel',
    },
  },
  {
    id: 'teal-reflection',
    label: 'Teal reflection',
    object: {
      fillKind: 'gradient',
      fill: '#0f7a6d',
      gradientTo: '#7fd1c0',
      outline: '#084f45',
      effect: 'reflection',
    },
  },
];
