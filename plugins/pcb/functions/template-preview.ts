import type { TemplatePreview } from './project-home';
import type { ProjectTemplate } from './project-templates';

export function templatePreview(template: ProjectTemplate): TemplatePreview {
  const { widthMm, heightMm } = template.board;
  const scale = 84 / Math.max(widthMm, heightMm, 1);
  const width = Math.max(8, widthMm * scale);
  const height = Math.max(8, heightMm * scale);
  const x = (100 - width) / 2;
  const y = (100 - height) / 2;
  const inset = Math.min(7, width / 5, height / 5);
  return {
    outline: { x, y, width, height },
    holes: [
      { x: x + inset, y: y + inset, r: 2.2 },
      { x: x + width - inset, y: y + inset, r: 2.2 },
      { x: x + inset, y: y + height - inset, r: 2.2 },
      { x: x + width - inset, y: y + height - inset, r: 2.2 },
    ],
  };
}
