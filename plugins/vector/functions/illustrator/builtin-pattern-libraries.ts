import { defaultPatternPaint } from './default-pattern-paint';
import type { PatternPaint } from './model';
import type { PatternLibrary } from './patterns';

export function builtinPatternLibraries(): PatternLibrary[] {
  const mk = (name: string, patch: Partial<PatternPaint>) => ({
    name,
    paint: defaultPatternPaint(patch),
  });
  return [
    {
      name: 'Basic Graphics',
      patterns: [
        mk('Dots Grid', { motif: 'dots' }),
        mk('Dots Brick', { motif: 'dots', tileType: 'brick-row' }),
        mk('Stripes', { motif: 'stripes', tileWidth: 16, tileHeight: 16 }),
        mk('Checker', { motif: 'checker', tileWidth: 32, tileHeight: 32 }),
        mk('Crosshatch', { motif: 'crosshatch' }),
        mk('Grid Lines', { motif: 'grid', background: null }),
        mk('Hex Dots', { motif: 'dots', tileType: 'hex-row' }),
        mk('Hex Column Dots', { motif: 'dots', tileType: 'hex-column' }),
      ],
    },
    {
      name: 'Decorative',
      patterns: [
        mk('Navy Dots', { motif: 'dots', foreground: '#1d3557', background: '#f1faee' }),
        mk('Brick Checker', {
          motif: 'checker',
          tileType: 'brick-column',
          foreground: '#9d0208',
          background: '#ffba08',
        }),
      ],
    },
  ];
}
