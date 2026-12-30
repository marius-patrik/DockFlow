import type { DocumentTemplate } from './backstage';
import { textLines } from './backstage-text-lines';
import { templateStarterContent } from './template-starter-content';

/**
 * Preview-thumbnail lines: the starter content's first text lines,
 * capped and truncated. Blank previews as an empty page; custom
 * templates (no stored content) preview as title + category.
 */
export function templatePreviewLines(template: DocumentTemplate, maxLines = 6): string[] {
  const starter = templateStarterContent(template);
  const lines = starter === null ? [template.title, template.category] : textLines(starter);
  return lines
    .slice(0, Math.max(0, maxLines))
    .map((line) => (line.length > 48 ? `${line.slice(0, 47)}…` : line));
}
