import { normalizePaint, type PatternPaint } from './model';

export function defaultPatternPaint(patch: Partial<PatternPaint> = {}): PatternPaint {
  return normalizePaint({
    type: 'pattern',
    motif: 'dots',
    foreground: '#1c1c1e',
    background: '#ffffff',
    scale: 24,
    rotation: 0,
    offsetX: 0,
    offsetY: 0,
    tileType: 'grid',
    editing: { dimCopies: true, showTileEdge: true, copies: 5, fade: 0.5 },
    ...patch,
  }) as PatternPaint;
}
