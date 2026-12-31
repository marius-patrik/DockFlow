import type { DocumentPageBackground } from '@dockflow/lib/document-types';

/** CSS background value for the page surface ('' = stock paper). */
export function pageBackgroundCss(background: DocumentPageBackground): string {
  switch (background.kind) {
    case 'fill':
      return background.colour;
    case 'gradient':
      return `linear-gradient(${background.angle}deg, ${background.colour}, ${background.colour2})`;
    case 'pattern': {
      const c = background.colour2;
      const patterns: Record<string, string> = {
        dots: `radial-gradient(circle, ${c} 1.5px, transparent 1.6px) 0 0/18px 18px, ${background.colour}`,
        grid: `linear-gradient(${c} 1px, transparent 1px) 0 0/100% 24px, linear-gradient(90deg, ${c} 1px, transparent 1px) 0 0/24px 100%, ${background.colour}`,
        diagonal: `repeating-linear-gradient(45deg, ${c} 0 2px, transparent 2px 14px), ${background.colour}`,
        crosshatch: `repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px 10px), repeating-linear-gradient(-45deg, ${c} 0 1px, transparent 1px 10px), ${background.colour}`,
        checker: `repeating-conic-gradient(${c} 0% 25%, ${background.colour} 0% 50%) 0 0/32px 32px`,
        waves: `radial-gradient(circle at 50% 120%, transparent 60%, ${c} 61%, transparent 62%) 0 0/36px 18px, ${background.colour}`,
      };
      return patterns[background.pattern] ?? patterns.dots ?? '';
    }
    case 'texture': {
      const tints: Record<string, string> = {
        paper: '#faf7f0',
        canvas: '#f3efe6',
        linen: '#f6f1e7',
        stone: '#eceae6',
        parchment: '#f7ecd2',
      };
      const tint = tints[background.pattern] ?? tints.paper;
      return `radial-gradient(circle, rgb(0 0 0 / 0.05) 1px, transparent 1.2px) 0 0/7px 7px, linear-gradient(${background.colour}, ${tint})`;
    }
    case 'picture':
      return background.picture
        ? `center/cover no-repeat url("${background.picture}")`
        : background.colour;
    default:
      return '';
  }
}
