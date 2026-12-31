import { TEMPLATE_PREVIEW_SIZES, type TemplatePreviewSize } from './backstage';

export function normalizeTemplatePreviewSize(value: unknown): TemplatePreviewSize {
  return TEMPLATE_PREVIEW_SIZES.includes(value as TemplatePreviewSize)
    ? (value as TemplatePreviewSize)
    : 'medium';
}
