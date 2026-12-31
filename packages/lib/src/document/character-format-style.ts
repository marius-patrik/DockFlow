import {
  type CharacterFormat,
  SHRUNK_RUN_FONT_SIZE_EM,
} from '@dockflow/lib/document/character-format';
import { openTypeFeatures } from '@dockflow/lib/document/open-type-features';

/** Inline CSS for the editor span; empty string when nothing set. */
export function characterFormatStyle(format: CharacterFormat): string {
  const parts: string[] = [];
  if (format.fontFamily) parts.push(`font-family: "${format.fontFamily.replace(/"/g, '')}"`);
  if (format.fontSizePt) parts.push(`font-size: ${format.fontSizePt}pt`);
  if (format.underlineStyle) {
    const cssStyle = format.underlineStyle === 'single' ? 'solid' : format.underlineStyle;
    parts.push('text-decoration-line: underline', `text-decoration-style: ${cssStyle}`);
    if (format.underlineColor) parts.push(`text-decoration-color: ${format.underlineColor}`);
  }
  if (format.spacingPt) parts.push(`letter-spacing: ${format.spacingPt}pt`);
  if (format.positionPt) parts.push(`vertical-align: ${format.positionPt}pt`);
  if (format.kerningPt) parts.push('font-kerning: normal');
  if (format.scalePercent) {
    parts.push(
      'display: inline-block',
      `transform: scaleX(${format.scalePercent / 100})`,
      'transform-origin: left center',
    );
  }
  const features = openTypeFeatures(format);
  if (features.length) {
    parts.push(
      `font-feature-settings: ${features.map(([tag, value]) => `"${tag}" ${value}`).join(', ')}`,
    );
  }
  if (format.shadingColor) parts.push(`background-color: ${format.shadingColor}`);
  if (format.borderColor) {
    parts.push(`border: 0.5pt solid ${format.borderColor}`, 'padding: 0 1pt');
  }
  if (format.textEffect) {
    const colour = format.effectColor ?? '#808080';
    if (format.textEffect === 'outline') parts.push(`-webkit-text-stroke: 0.5pt ${colour}`);
    if (format.textEffect === 'shadow') parts.push(`text-shadow: 1pt 1pt 1pt ${colour}`);
    if (format.textEffect === 'glow') parts.push(`text-shadow: 0 0 4pt ${colour}`);
    if (format.textEffect === 'reflection') {
      parts.push('-webkit-box-reflect: below 0 linear-gradient(transparent 60%, rgba(0,0,0,0.35))');
    }
  }
  if (format.enclose) {
    const pad = format.encloseStyle === 'enlarge' ? '0.22em 0.5em' : '0.08em 0.3em';
    parts.push(
      'display: inline-block',
      'text-align: center',
      `padding: ${pad}`,
      'line-height: 1.2',
    );
    if (format.encloseStyle === 'shrink') parts.push(`font-size: ${SHRUNK_RUN_FONT_SIZE_EM}em`);
    if (format.enclose === 'circle') {
      parts.push('border: 0.75pt solid currentColor', 'border-radius: 50%');
    } else if (format.enclose === 'box') {
      parts.push('border: 0.75pt solid currentColor', 'border-radius: 0.1em');
    } else {
      // Triangle/diamond have no CSS border form: an SVG stroke
      // stretched to the run box draws the symbol.
      const points = format.enclose === 'triangle' ? '50,3 97,97 3,97' : '50,3 97,50 50,97 3,50';
      const svg =
        `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' ` +
        `preserveAspectRatio='none'><polygon points='${points}' fill='none' ` +
        `stroke='black' stroke-width='3'/></svg>`;
      parts.push(
        `background-image: url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
        'background-size: 100% 100%',
        'background-repeat: no-repeat',
      );
      if (format.enclose === 'triangle') parts.push('padding-top: 0.45em');
    }
  }
  if (format.rubyText) {
    // The guide itself renders via ::before attr() in document.css;
    // the span reserves the line above the base text.
    parts.push('display: inline-block', 'position: relative', 'padding-top: 0.6em');
  }
  if (format.eastAsianLayout === 'horizontal-in-vertical') {
    // Tate-chu-yoko: the run stays horizontal inside vertical text;
    // writing-mode makes the effect visible in horizontal pages too.
    parts.push(
      'display: inline-block',
      'writing-mode: vertical-rl',
      'text-combine-upright: all',
      'text-orientation: mixed',
    );
  }
  if (format.eastAsianLayout === 'combine-characters') {
    // Word stacks the run in two rows within one character cell.
    parts.push(
      'display: inline-block',
      'max-width: 2.2ch',
      'word-break: break-all',
      'line-height: 1',
      'text-align: center',
      `font-size: ${SHRUNK_RUN_FONT_SIZE_EM}em`,
      'vertical-align: middle',
    );
  }
  if (format.fitTextWidthCm) {
    parts.push(
      'display: inline-block',
      `width: ${format.fitTextWidthCm}cm`,
      'text-align: justify',
      'text-align-last: justify',
      'text-justify: inter-character',
    );
  }
  return parts.join('; ');
}
