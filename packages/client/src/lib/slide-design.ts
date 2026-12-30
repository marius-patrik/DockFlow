import { applyLayoutToSlide } from './apply-layout-to-slide';
import { applyThemeToDeck } from './apply-theme-to-deck';
import { SLIDE_THEMES } from './slide-layouts';
import {
  type Slide,
  type SlideBackgroundFill,
  type SlideDeck,
  type SlideLayout,
  type SlideShape,
  type SlideTheme,
  slideBackgroundFillSchema,
  slideThemeSchema,
} from './slide-model';

/** Design (slice 15, §5): themes, variants, slide size, background, ideas. */

export const THEME_COLOR_SLOTS = [
  'dk1',
  'lt1',
  'dk2',
  'lt2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
] as const;

function hexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const n = Number.parseInt(m[1] ?? '', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function mixColors(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexRgb(a);
  const [r2, g2, b2] = hexRgb(b);
  return rgbHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/** Rotate hue by degrees, keeping saturation/lightness (accent ramp). */
export function rotateHue(hex: string, degrees: number): string {
  const [r, g, b] = hexRgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return hex;
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  h = (((h + degrees) % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const seg: [number, number, number][] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const [rr, gg, bb] = seg[Math.floor(h / 60) % 6] ?? [0, 0, 0];
  return rgbHex((rr + m) * 255, (gg + m) * 255, (bb + m) * 255);
}

/** 12 theme colours derived from a theme's text/background/accent. */
export function deriveThemeColors(theme: SlideTheme): string[] {
  return [
    theme.text,
    theme.background,
    mixColors(theme.text, theme.accent, 0.35),
    mixColors(theme.background, theme.accent, 0.18),
    theme.accent,
    rotateHue(theme.accent, 40),
    rotateHue(theme.accent, 90),
    rotateHue(theme.accent, 150),
    rotateHue(theme.accent, 210),
    rotateHue(theme.accent, 280),
    theme.accent,
    mixColors(theme.accent, theme.text, 0.4),
  ];
}

export function themeColors(theme: SlideTheme): string[] {
  const derived = deriveThemeColors(theme);
  return THEME_COLOR_SLOTS.map((_, i) => theme.colors[i] ?? derived[i] ?? '');
}

/** Set the 12 slots; text/background/accent mirror dk1/lt1/accent1. */
export function withThemeColors(theme: SlideTheme, colors: string[]): SlideTheme {
  const slots = THEME_COLOR_SLOTS.map((_, i) => colors[i] ?? themeColors(theme)[i] ?? '');
  return {
    ...theme,
    colors: slots,
    text: slots[0] ?? '',
    background: slots[1] ?? '',
    accent: slots[4] ?? '',
  };
}

function makeTheme(partial: Partial<SlideTheme> & Pick<SlideTheme, 'name'>): SlideTheme {
  const theme = slideThemeSchema.parse(partial);
  return { ...theme, colors: themeColors(theme) };
}

export const DESIGN_THEMES: SlideTheme[] = [
  ...SLIDE_THEMES.map((t) => makeTheme(t)),
  makeTheme({
    name: 'Ocean',
    background: '#ecfeff',
    text: '#164e63',
    accent: '#0891b2',
    headingFont: 'Calibri',
    bodyFont: 'Calibri',
  }),
  makeTheme({
    name: 'Sunset',
    background: '#fff7ed',
    text: '#431407',
    accent: '#ea580c',
    headingFont: 'Georgia',
    bodyFont: 'Calibri',
  }),
  makeTheme({
    name: 'Graphite',
    background: '#18181b',
    text: '#fafafa',
    accent: '#a1a1aa',
    headingFont: 'Calibri',
    bodyFont: 'Calibri',
  }),
  makeTheme({
    name: 'Botanical',
    background: '#f7fee7',
    text: '#1a2e05',
    accent: '#65a30d',
    headingFont: 'Georgia',
    bodyFont: 'Georgia',
  }),
  makeTheme({
    name: 'Royal',
    background: '#eff6ff',
    text: '#172554',
    accent: '#1d4ed8',
    headingFont: 'Georgia',
    bodyFont: 'Calibri',
  }),
  makeTheme({
    name: 'Sand',
    background: '#fafaf9',
    text: '#44403c',
    accent: '#b45309',
    headingFont: 'Calibri',
    bodyFont: 'Calibri',
  }),
];

export interface ColorVariant {
  id: string;
  label: string;
  accents: string[];
}
export const COLOR_VARIANTS: ColorVariant[] = [
  {
    id: 'office',
    label: 'Office',
    accents: ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'],
  },
  {
    id: 'warm',
    label: 'Warm',
    accents: ['#c55a11', '#bf8f00', '#7f6000', '#833c00', '#a64d79', '#674ea7'],
  },
  {
    id: 'cool',
    label: 'Cool',
    accents: ['#2e75b6', '#548235', '#bf8f00', '#7f7f7f', '#385723', '#264478'],
  },
  {
    id: 'vivid',
    label: 'Vivid',
    accents: ['#ff0000', '#ff6600', '#ffcc00', '#00b050', '#00b0f0', '#7030a0'],
  },
  {
    id: 'pastel',
    label: 'Pastel',
    accents: ['#8eaadb', '#f4b183', '#ffe699', '#a9d08e', '#9bc2e6', '#c9a0dc'],
  },
  {
    id: 'mono',
    label: 'Monochrome',
    accents: ['#404040', '#595959', '#737373', '#8c8c8c', '#a6a6a6', '#bfbfbf'],
  },
];

export interface FontVariant {
  id: string;
  label: string;
  heading: string;
  body: string;
  script: string;
}
export const FONT_VARIANTS: FontVariant[] = [
  {
    id: 'office',
    label: 'Calibri / Calibri',
    heading: 'Calibri',
    body: 'Calibri',
    script: 'Latin',
  },
  {
    id: 'georgia',
    label: 'Georgia / Calibri',
    heading: 'Georgia',
    body: 'Calibri',
    script: 'Latin',
  },
  { id: 'arial', label: 'Arial / Arial', heading: 'Arial', body: 'Arial', script: 'Latin' },
  {
    id: 'times',
    label: 'Times New Roman / Calibri',
    heading: 'Times New Roman',
    body: 'Calibri',
    script: 'Latin',
  },
  {
    id: 'cambria',
    label: 'Cambria / Calibri',
    heading: 'Cambria',
    body: 'Calibri',
    script: 'Latin',
  },
  {
    id: 'central-europe',
    label: 'Calibri (Czech/Slovak diacritics)',
    heading: 'Calibri',
    body: 'Calibri',
    script: 'Latin Extended',
  },
  {
    id: 'east-asian',
    label: 'Microsoft YaHei / DengXian',
    heading: 'Microsoft YaHei',
    body: 'DengXian',
    script: 'East Asian',
  },
  {
    id: 'complex',
    label: 'Traditional Arabic / Arial',
    heading: 'Traditional Arabic',
    body: 'Arial',
    script: 'Complex scripts',
  },
];

export const EFFECT_VARIANTS = [
  { id: 'none', label: 'None', detail: 'Flat lines and fills' },
  { id: 'subtle', label: 'Subtle', detail: 'Soft shadow, thin outline' },
  { id: 'moderate', label: 'Moderate', detail: 'Shadow + reflection accents' },
  { id: 'intense', label: 'Intense', detail: 'Strong shadow, glow, bevel' },
] as const;

export const BACKGROUND_STYLES = [
  { id: 'light-1', label: 'Light style 1' },
  { id: 'light-2', label: 'Light style 2' },
  { id: 'dark-1', label: 'Dark style 1' },
  { id: 'dark-2', label: 'Dark style 2' },
  { id: 'accent-1', label: 'Accent style 1' },
  { id: 'accent-gradient', label: 'Accent gradient' },
  { id: 'accent-pattern', label: 'Accent pattern' },
] as const;

export function backgroundStyleFill(theme: SlideTheme, styleId: string): SlideBackgroundFill {
  const colors = themeColors(theme);
  const base = slideBackgroundFillSchema.parse({});
  switch (styleId) {
    case 'light-2':
      return { ...base, kind: 'solid', color: colors[3] ?? '' };
    case 'dark-1':
      return { ...base, kind: 'solid', color: colors[0] ?? '' };
    case 'dark-2':
      return { ...base, kind: 'solid', color: colors[2] ?? '' };
    case 'accent-1':
      return { ...base, kind: 'solid', color: colors[4] ?? '' };
    case 'accent-gradient':
      return {
        ...base,
        kind: 'gradient',
        color: colors[4] ?? '',
        gradientStops: [
          { color: colors[4] ?? '', position: 0 },
          { color: colors[1] ?? '', position: 1 },
        ],
        gradientAngle: 135,
      };
    case 'accent-pattern':
      return {
        ...base,
        kind: 'pattern',
        color: colors[1] ?? '',
        pattern: 'dots',
        patternForeground: colors[4] ?? '',
        patternBackground: colors[1] ?? '',
      };
    default:
      return { ...base, kind: 'solid', color: colors[1] ?? '' };
  }
}

export function applyColorVariant(theme: SlideTheme, variantId: string): SlideTheme {
  const variant = COLOR_VARIANTS.find((v) => v.id === variantId);
  if (!variant) return theme;
  const colors = themeColors(theme);
  variant.accents.forEach((accent, i) => {
    colors[4 + i] = accent;
  });
  colors[10] = variant.accents[0] ?? colors[10] ?? '';
  return { ...withThemeColors(theme, colors), variant: variantId };
}

export function applyFontVariant(theme: SlideTheme, variantId: string): SlideTheme {
  const variant = FONT_VARIANTS.find((v) => v.id === variantId);
  if (!variant) return theme;
  return { ...theme, headingFont: variant.heading, bodyFont: variant.body, variant: variantId };
}

export function applyEffectVariant(theme: SlideTheme, variantId: string): SlideTheme {
  const variant = EFFECT_VARIANTS.find((v) => v.id === variantId);
  if (!variant) return theme;
  return { ...theme, effects: variant.id, variant: variantId };
}

/** Apply a theme to all slides (clears overrides) or selected slides only. */
export function applyThemeScope(
  deck: SlideDeck,
  theme: SlideTheme,
  slideIds: string[] | null,
): SlideDeck {
  const full = makeTheme(theme);
  if (!slideIds) {
    const applied = applyThemeToDeck(deck, full);
    return {
      ...applied,
      slides: applied.slides.map((s) => ({
        ...s,
        themeOverride: null,
        backgroundFill: { ...s.backgroundFill, kind: 'solid' as const, color: full.background },
      })),
    };
  }
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      slideIds.includes(slide.id)
        ? {
            ...slide,
            themeOverride: full,
            background: full.background,
            backgroundFill: {
              ...slide.backgroundFill,
              kind: 'solid' as const,
              color: full.background,
            },
            shapes: slide.shapes.map((s) =>
              s.role === 'title' || s.role === 'body'
                ? {
                    ...s,
                    color: full.text,
                    fontFamily: s.role === 'title' ? full.headingFont : full.bodyFont,
                  }
                : s,
            ),
          }
        : slide,
    ),
  };
}

export const SLIDE_SIZE_PRESETS = [
  { id: '16-9', label: 'Widescreen 16:9', widthIn: 13.333, heightIn: 7.5 },
  { id: '16-10', label: 'Widescreen 16:10', widthIn: 10, heightIn: 6.25 },
  { id: '4-3', label: 'Standard 4:3', widthIn: 10, heightIn: 7.5 },
  { id: 'a4', label: 'A4 landscape', widthIn: 11.69, heightIn: 8.27 },
  { id: 'a4-portrait', label: 'A4 portrait', widthIn: 8.27, heightIn: 11.69 },
  { id: 'letter', label: 'Letter landscape', widthIn: 11, heightIn: 8.5 },
  { id: 'letter-portrait', label: 'Letter portrait', widthIn: 8.5, heightIn: 11 },
  { id: 'banner', label: 'Banner', widthIn: 8, heightIn: 1 },
  { id: 'overhead', label: 'Overhead', widthIn: 10, heightIn: 7.5 },
  { id: '35mm', label: '35mm slides', widthIn: 11.25, heightIn: 7.5 },
  { id: 'ledger', label: 'Ledger', widthIn: 17, heightIn: 11 },
  { id: 'portrait-9-16', label: 'Portrait 9:16', widthIn: 7.5, heightIn: 13.333 },
] as const;

export type ResizeMode = 'maximize' | 'fit' | 'none';

/** Resize the deck; maximize scales content to fill, fit scales + centres. */
export function resizeDeck(
  deck: SlideDeck,
  widthIn: number,
  heightIn: number,
  mode: ResizeMode,
): SlideDeck {
  const w = Math.min(30, Math.max(1, widthIn));
  const h = Math.min(30, Math.max(1, heightIn));
  const sx = w / deck.widthIn;
  const sy = h / deck.heightIn;
  const scale = mode === 'maximize' ? Math.max(sx, sy) : mode === 'fit' ? Math.min(sx, sy) : 1;
  const offsetX = mode === 'none' ? 0 : (w - deck.widthIn * scale) / 2;
  const offsetY = mode === 'none' ? 0 : (h - deck.heightIn * scale) / 2;
  const scaleShape = (s: SlideShape): SlideShape => ({
    ...s,
    x: s.x * scale + offsetX,
    y: s.y * scale + offsetY,
    w: s.w * scale,
    h: s.h * scale,
    fontSize: Math.min(400, Math.max(6, s.fontSize * scale)),
  });
  return {
    ...deck,
    widthIn: w,
    heightIn: h,
    slides: deck.slides.map((slide) => ({ ...slide, shapes: slide.shapes.map(scaleShape) })),
  };
}

export const BACKGROUND_PATTERNS = [
  'diagonal',
  'cross',
  'dots',
  'grid',
  'horizontal',
  'vertical',
  'checker',
] as const;
export const BACKGROUND_TEXTURES = ['paper', 'canvas', 'grid', 'dots', 'diagonal'] as const;

function withTransparency(hex: string, transparency: number): string {
  if (transparency <= 0) return hex;
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${(1 - transparency).toFixed(3)})`;
}

function patternImage(pattern: string, fg: string, bg: string): string {
  switch (pattern) {
    case 'dots':
      return `radial-gradient(circle, ${fg} 1.5px, ${bg} 1.6px)`;
    case 'grid':
      return `linear-gradient(${fg} 1px, transparent 1px), linear-gradient(90deg, ${fg} 1px, ${bg} 1px)`;
    case 'cross':
      return `repeating-linear-gradient(45deg, ${fg} 0 1px, ${bg} 1px 10px), repeating-linear-gradient(-45deg, ${fg} 0 1px, transparent 1px 10px)`;
    case 'horizontal':
      return `repeating-linear-gradient(0deg, ${fg} 0 1px, ${bg} 1px 8px)`;
    case 'vertical':
      return `repeating-linear-gradient(90deg, ${fg} 0 1px, ${bg} 1px 8px)`;
    case 'checker':
      return `repeating-conic-gradient(${fg} 0% 25%, ${bg} 0% 50%)`;
    default:
      return `repeating-linear-gradient(45deg, ${fg} 0 1px, ${bg} 1px 10px)`;
  }
}

const ALIGN_POSITION: Record<SlideBackgroundFill['alignment'], string> = {
  'top-left': '0% 0%',
  top: '50% 0%',
  'top-right': '100% 0%',
  left: '0% 50%',
  center: '50% 50%',
  right: '100% 50%',
  'bottom-left': '0% 100%',
  bottom: '50% 100%',
  'bottom-right': '100% 100%',
};

/** CSS background for a fill (canvas, thumbnail, present share this). */
export function backgroundCss(fill: SlideBackgroundFill): Record<string, string> {
  const color = withTransparency(fill.color, fill.transparency);
  const offset = `${fill.offsetXPct}% ${fill.offsetYPct}%`;
  switch (fill.kind) {
    case 'gradient': {
      const stops = (
        fill.gradientStops.length
          ? fill.gradientStops
          : [
              { color: fill.color, position: 0 },
              { color: '#ffffff', position: 1 },
            ]
      )
        .map(
          (s) => `${withTransparency(s.color, fill.transparency)} ${Math.round(s.position * 100)}%`,
        )
        .join(', ');
      return {
        backgroundColor: color,
        backgroundImage:
          fill.gradientType === 'radial'
            ? `radial-gradient(circle, ${stops})`
            : `linear-gradient(${fill.gradientAngle}deg, ${stops})`,
      };
    }
    case 'picture':
      return fill.pictureDataUrl
        ? {
            backgroundColor: color,
            backgroundImage: `url("${fill.pictureDataUrl}")`,
            backgroundRepeat: fill.tile ? 'repeat' : 'no-repeat',
            backgroundSize: fill.tile ? `${fill.tileScalePct}%` : 'cover',
            backgroundPosition: fill.tile ? offset : ALIGN_POSITION[fill.alignment],
          }
        : { backgroundColor: color };
    case 'texture': {
      const fg = mixColors(fill.color, '#000000', 0.12);
      return {
        backgroundColor: color,
        backgroundImage: patternImage(
          fill.texture === 'paper' || fill.texture === 'canvas' ? 'dots' : fill.texture,
          fg,
          color,
        ),
        backgroundSize: `${Math.max(4, fill.tileScalePct / 8)}px ${Math.max(4, fill.tileScalePct / 8)}px`,
        backgroundPosition: offset,
      };
    }
    case 'pattern':
      return {
        backgroundColor: fill.patternBackground,
        backgroundImage: patternImage(fill.pattern, fill.patternForeground, fill.patternBackground),
        backgroundSize: `${Math.max(6, fill.tileScalePct / 6)}px ${Math.max(6, fill.tileScalePct / 6)}px`,
        backgroundPosition: offset,
      };
    default:
      return { backgroundColor: color };
  }
}

/** Solid mirror colour kept on `slide.background` for thumbnails/PPTX. */
export function backgroundMirrorColor(fill: SlideBackgroundFill): string {
  if (fill.kind === 'gradient') return fill.gradientStops[0]?.color ?? fill.color;
  if (fill.kind === 'pattern') return fill.patternBackground;
  return fill.color;
}

export function applyBackgroundFill(
  deck: SlideDeck,
  fill: SlideBackgroundFill,
  slideIds: string[] | null,
): SlideDeck {
  const parsed = slideBackgroundFillSchema.parse(fill);
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      !slideIds || slideIds.includes(slide.id)
        ? { ...slide, backgroundFill: parsed, background: backgroundMirrorColor(parsed) }
        : slide,
    ),
  };
}

export function resetSlideBackground(deck: SlideDeck, slideId: string): SlideDeck {
  const slide = deck.slides.find((s) => s.id === slideId);
  const theme = slide?.themeOverride ?? deck.theme;
  return applyBackgroundFill(
    deck,
    slideBackgroundFillSchema.parse({ kind: 'solid', color: theme.background }),
    [slideId],
  );
}

export function visibleSlideShapes(slide: Slide): SlideShape[] {
  return slide.hideBackgroundGraphics
    ? slide.shapes.filter((s) => !s.backgroundGraphic)
    : slide.shapes;
}

/** Parse a DrawingML theme (theme1.xml inside .thmx/.potx, or raw XML). */
export function parseThemeXml(xml: string, fallbackName = 'Imported theme'): SlideTheme {
  const name = /<a:theme[^>]*\bname="([^"]+)"/.exec(xml)?.[1] ?? fallbackName;
  const scheme = /<a:clrScheme[\s\S]*?<\/a:clrScheme>/.exec(xml)?.[0] ?? xml;
  const colors = THEME_COLOR_SLOTS.map((slot) => {
    const block = new RegExp(`<a:${slot}>([\\s\\S]*?)</a:${slot}>`).exec(scheme)?.[1] ?? '';
    const srgb = /<a:srgbClr[^>]*\bval="([0-9a-fA-F]{6})"/.exec(block)?.[1];
    const sys = /<a:sysClr[^>]*\blastClr="([0-9a-fA-F]{6})"/.exec(block)?.[1];
    const value = srgb ?? sys;
    return value ? `#${value.toLowerCase()}` : null;
  });
  const font = (tag: string, script = 'latin') => {
    const block = new RegExp(`<a:${tag}>([\\s\\S]*?)</a:${tag}>`).exec(xml)?.[1] ?? '';
    return new RegExp(`<a:${script}[^>]*\\btypeface="([^"]+)"`).exec(block)?.[1] ?? '';
  };
  const base = makeTheme({ name });
  const filled = colors.map((c, i) => c ?? themeColors(base)[i] ?? '');
  return {
    ...withThemeColors(base, filled),
    headingFont: font('majorFont') || base.headingFont,
    bodyFont: font('minorFont') || base.bodyFont,
    headingFontEa: font('majorFont', 'ea'),
    bodyFontEa: font('minorFont', 'ea'),
    headingFontCs: font('majorFont', 'cs'),
    bodyFontCs: font('minorFont', 'cs'),
  };
}

function xmlEscape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** DrawingML theme XML for save-current-theme (.thmx theme part). */
export function themeToXml(theme: SlideTheme): string {
  const colors = themeColors(theme);
  const scheme = THEME_COLOR_SLOTS.map(
    (slot, i) =>
      `    <a:${slot}><a:srgbClr val="${(colors[i] ?? '').replace('#', '').toUpperCase()}"/></a:${slot}>`,
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${xmlEscape(theme.name)}">
  <a:themeElements>
    <a:clrScheme name="${xmlEscape(theme.name)}">
${scheme}
    </a:clrScheme>
    <a:fontScheme name="${xmlEscape(theme.name)}">
      <a:majorFont><a:latin typeface="${xmlEscape(theme.headingFont)}"/><a:ea typeface="${xmlEscape(theme.headingFontEa)}"/><a:cs typeface="${xmlEscape(theme.headingFontCs)}"/></a:majorFont>
      <a:minorFont><a:latin typeface="${xmlEscape(theme.bodyFont)}"/><a:ea typeface="${xmlEscape(theme.bodyFontEa)}"/><a:cs typeface="${xmlEscape(theme.bodyFontCs)}"/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="${xmlEscape(theme.name)}"/>
  </a:themeElements>
</a:theme>
`;
}

export function saveCustomTheme(deck: SlideDeck, name: string): SlideDeck {
  const theme = makeTheme({ ...deck.theme, name: name.trim() || deck.theme.name });
  return {
    ...deck,
    customThemes: [...deck.customThemes.filter((t) => t.name !== theme.name), theme].slice(-50),
  };
}

export interface DesignIdea {
  id: string;
  kind: 'layout' | 'theme' | 'background' | 'variant';
  title: string;
  detail: string;
  layout?: SlideLayout;
  themeName?: string;
  backgroundStyleId?: string;
  colorVariantId?: string;
}

/** Deterministic content-aware Design Ideas (rule-based, no fake AI). */
export function designIdeas(deck: SlideDeck, slideIndex: number, seed = 0): DesignIdea[] {
  const slide = (deck.slides[slideIndex] ?? deck.slides[0])!;
  const ideas: DesignIdea[] = [];
  const title = slide.shapes.find((s) => s.role === 'title')?.text.trim() ?? '';
  const bodyLines = slide.shapes
    .filter((s) => s.role === 'body')
    .flatMap((s) => s.text.split('\n').filter(Boolean));
  const hasPicture = slide.shapes.some((s) => s.kind === 'image' || s.kind === 'video');
  if (slideIndex === 0)
    ideas.push({
      id: 'title-layout',
      kind: 'layout',
      title: 'Title slide layout',
      detail: 'Centre the opening title with a subtitle.',
      layout: 'title',
    });
  if (title && bodyLines.length === 0 && slideIndex > 0)
    ideas.push({
      id: 'section-layout',
      kind: 'layout',
      title: 'Section header',
      detail: 'A title-only slide reads as a section break.',
      layout: 'section',
    });
  if (bodyLines.length >= 6)
    ideas.push({
      id: 'two-content',
      kind: 'layout',
      title: 'Split into two columns',
      detail: `${bodyLines.length} lines — two content areas balance the slide.`,
      layout: 'two-content',
    });
  if (hasPicture)
    ideas.push({
      id: 'picture-caption',
      kind: 'layout',
      title: 'Picture with caption',
      detail: 'Give the picture a caption area.',
      layout: 'picture-caption',
    });
  if (slideIndex === deck.slides.length - 1 && deck.slides.length > 1)
    ideas.push({
      id: 'closing-section',
      kind: 'layout',
      title: 'Closing slide',
      detail: 'End on a section-style thank-you slide.',
      layout: 'section',
    });
  for (const theme of DESIGN_THEMES.filter((t) => t.name !== deck.theme.name).slice(0, 3))
    ideas.push({
      id: `theme-${theme.name}`,
      kind: 'theme',
      title: `${theme.name} theme`,
      detail: `${theme.headingFont} headings on ${theme.background}.`,
      themeName: theme.name,
    });
  ideas.push(
    {
      id: 'bg-accent-gradient',
      kind: 'background',
      title: 'Accent gradient background',
      detail: 'Gradient from the theme accent into the background.',
      backgroundStyleId: 'accent-gradient',
    },
    {
      id: 'variant-vivid',
      kind: 'variant',
      title: 'Vivid colour variant',
      detail: 'Stronger accent colours across the deck.',
      colorVariantId: 'vivid',
    },
  );
  const visible = ideas.filter((idea) => !deck.designIdeasDismissed.includes(idea.id));
  if (!visible.length) return [];
  const rotate = ((seed % visible.length) + visible.length) % visible.length;
  return [...visible.slice(rotate), ...visible.slice(0, rotate)];
}

export function applyDesignIdea(deck: SlideDeck, slideIndex: number, idea: DesignIdea): SlideDeck {
  const slide = deck.slides[slideIndex];
  if (!slide) return deck;
  if (idea.kind === 'layout' && idea.layout)
    return {
      ...deck,
      slides: deck.slides.map((s, i) =>
        i === slideIndex ? applyLayoutToSlide(s, idea.layout as SlideLayout, deck) : s,
      ),
    };
  if (idea.kind === 'theme' && idea.themeName) {
    const theme = DESIGN_THEMES.find((t) => t.name === idea.themeName);
    return theme ? applyThemeScope(deck, theme, null) : deck;
  }
  if (idea.kind === 'background' && idea.backgroundStyleId)
    return applyBackgroundFill(deck, backgroundStyleFill(deck.theme, idea.backgroundStyleId), [
      slide.id,
    ]);
  if (idea.kind === 'variant' && idea.colorVariantId)
    return applyThemeScope(deck, applyColorVariant(deck.theme, idea.colorVariantId), null);
  return deck;
}

export function designCatalogue() {
  return {
    themes: DESIGN_THEMES,
    colorVariants: COLOR_VARIANTS,
    fontVariants: FONT_VARIANTS,
    effectVariants: EFFECT_VARIANTS,
    backgroundStyles: BACKGROUND_STYLES,
    sizePresets: SLIDE_SIZE_PRESETS,
    patterns: BACKGROUND_PATTERNS,
    textures: BACKGROUND_TEXTURES,
    colorSlots: THEME_COLOR_SLOTS,
  };
}
