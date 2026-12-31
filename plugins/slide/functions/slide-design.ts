import { makeTheme } from './slide-design-make-theme';
import { SLIDE_THEMES } from './slide-layouts';
import type { SlideBackgroundFill, SlideLayout, SlideTheme } from './slide-model';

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

export const ALIGN_POSITION: Record<SlideBackgroundFill['alignment'], string> = {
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
export { applyBackgroundFill } from '../../../packages/client/src/lib/apply-background-fill';
export { applyColorVariant } from '../../../packages/client/src/lib/apply-color-variant';
export { applyDesignIdea } from '../../../packages/client/src/lib/apply-design-idea';
export { applyEffectVariant } from '../../../packages/client/src/lib/apply-effect-variant';
export { applyFontVariant } from '../../../packages/client/src/lib/apply-font-variant';
export { applyThemeScope } from '../../../packages/client/src/lib/apply-theme-scope';
export { backgroundCss } from '../../../packages/client/src/lib/background-css';
export { backgroundStyleFill } from './background-style-fill';
export { designIdeas } from '../../../packages/client/src/lib/design-ideas';
export { resetSlideBackground } from '../../../packages/client/src/lib/reset-slide-background';
export { resizeDeck } from '../../../packages/client/src/lib/resize-deck';
export { themeColors } from './theme-colors';
export { withThemeColors } from '../../../packages/client/src/lib/with-theme-colors';
