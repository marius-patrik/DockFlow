import {
  type SlideLayout,
  type SlideTheme,
  slideThemeSchema,
} from '@dockflow/lib/slide/slide-model';

export const SLIDE_LAYOUTS: { id: SlideLayout; label: string }[] = [
  { id: 'title', label: 'Title Slide' },
  { id: 'title-content', label: 'Title and Content' },
  { id: 'two-content', label: 'Two Content' },
  { id: 'section', label: 'Section Header' },
  { id: 'title-only', label: 'Title Only' },
  { id: 'blank', label: 'Blank' },
  { id: 'comparison', label: 'Comparison' },
  { id: 'content-caption', label: 'Content with Caption' },
  { id: 'picture-caption', label: 'Picture with Caption' },
  { id: 'title-vertical-text', label: 'Title and Vertical Text' },
  { id: 'vertical-title-text', label: 'Vertical Title and Text' },
];

export const SLIDE_THEMES: SlideTheme[] = (
  [
    {
      name: 'Dockflow',
      background: '#ffffff',
      text: '#111111',
      accent: '#2563eb',
      headingFont: 'Calibri',
      bodyFont: 'Calibri',
    },
    {
      name: 'Midnight',
      background: '#0f172a',
      text: '#f8fafc',
      accent: '#38bdf8',
      headingFont: 'Calibri',
      bodyFont: 'Calibri',
    },
    {
      name: 'Warm Paper',
      background: '#faf6ef',
      text: '#292524',
      accent: '#c2410c',
      headingFont: 'Georgia',
      bodyFont: 'Georgia',
    },
    {
      name: 'Forest',
      background: '#f0fdf4',
      text: '#14532d',
      accent: '#16a34a',
      headingFont: 'Calibri',
      bodyFont: 'Calibri',
    },
    {
      name: 'Plum',
      background: '#2e1065',
      text: '#f5f3ff',
      accent: '#c084fc',
      headingFont: 'Calibri',
      bodyFont: 'Calibri',
    },
    {
      name: 'Mono',
      background: '#ffffff',
      text: '#000000',
      accent: '#000000',
      headingFont: 'Courier New',
      bodyFont: 'Courier New',
    },
  ] as const
).map((t) => slideThemeSchema.parse(t));
export { applyLayoutToSlide } from '@dockflow/lib/apply-layout-to-slide';
export { resetSlideToLayout } from '@dockflow/lib/reset-slide-to-layout';
export { createSlideFromLayout } from '@dockflow/lib/slide/create-slide-from-layout';
