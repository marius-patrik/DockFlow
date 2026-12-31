import { FONT_CATALOGUE, FONT_SUBSTITUTES } from '@dockflow/lib/slide/slide-font';

export function substituteFont(family: string): string {
  if ((FONT_CATALOGUE as readonly string[]).includes(family)) return family;
  return FONT_SUBSTITUTES[family.toLowerCase()] ?? 'Calibri';
}
