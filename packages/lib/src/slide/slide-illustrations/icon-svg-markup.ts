import { slideIcon } from '@dockflow/lib/slide/slide-illustrations/slide-icon';

export function iconSvgMarkup(id: string, color: string): string {
  const found = slideIcon(id);
  if (!found) return '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${found.path}</svg>`;
}
