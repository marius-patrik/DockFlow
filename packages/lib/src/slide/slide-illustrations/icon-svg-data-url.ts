import { iconSvgMarkup } from '@dockflow/lib/slide/slide-illustrations/icon-svg-markup';

export function iconSvgDataUrl(id: string, color: string): string {
  return `data:image/svg+xml;base64,${btoa(iconSvgMarkup(id, color))}`;
}
