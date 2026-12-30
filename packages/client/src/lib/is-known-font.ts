import { FONT_CATALOGUE } from './slide-font';

export function isKnownFont(family: string): boolean {
  return (FONT_CATALOGUE as readonly string[]).includes(family);
}
