import { FONT_CATALOGUE } from '@dockflow/plugin-slide/functions/slide-font';

export function isKnownFont(family: string): boolean {
  return (FONT_CATALOGUE as readonly string[]).includes(family);
}
