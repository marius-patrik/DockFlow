import { iconSvgMarkup } from './icon-svg-markup';

export function iconSvgDataUrl(id: string, color: string): string {
  return `data:image/svg+xml;base64,${btoa(iconSvgMarkup(id, color))}`;
}
