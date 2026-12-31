import { existsSync } from 'node:fs';
import { FONT_DIRS, type FontFamily } from './illustrator-text';

const styleOf = (path: string) =>
  /BoldItalic|BoldOblique/.test(path)
    ? 'Bold Italic'
    : /Bold/.test(path)
      ? 'Bold'
      : /Italic|Oblique/.test(path)
        ? 'Italic'
        : 'Regular';

export function listFonts(): FontFamily[] {
  const families: FontFamily[] = [];
  if (process.env.ILLUSTRATOR_FONT && existsSync(process.env.ILLUSTRATOR_FONT)) {
    families.push({
      family: 'Custom',
      styles: [{ style: 'Regular', path: process.env.ILLUSTRATOR_FONT }],
    });
  }
  for (const [family, files] of FONT_DIRS) {
    const styles = files
      .map((f) => `/usr/share/fonts/truetype/${f}`)
      .filter((p) => existsSync(p))
      .map((path) => ({ style: styleOf(path), path }));
    if (styles.length) families.push({ family, styles });
  }
  return families;
}
