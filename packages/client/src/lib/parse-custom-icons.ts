import { sanitizeSvg } from '@/lib/sanitize-svg';
import type { CustomIcon } from './icon-theme';

export function parseCustomIcons(raw: unknown): CustomIcon[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): CustomIcon[] => {
    if (!entry || typeof entry !== 'object') return [];
    const icon = entry as Record<string, unknown>;
    if (typeof icon.id !== 'string' || typeof icon.svg !== 'string') return [];
    return [
      {
        id: icon.id,
        name: typeof icon.name === 'string' ? icon.name : icon.id,
        svg: sanitizeSvg(icon.svg),
      },
    ];
  });
}
