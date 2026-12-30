import type { LogoPosition } from './video-recording';

export function logoOverlayXY(position: LogoPosition, margin = 16): { x: string; y: string } {
  switch (position) {
    case 'top-left':
      return { x: String(margin), y: String(margin) };
    case 'top-right':
      return { x: `W-w-${margin}`, y: String(margin) };
    case 'bottom-left':
      return { x: String(margin), y: `H-h-${margin}` };
    case 'center':
      return { x: '(W-w)/2', y: '(H-h)/2' };
    default:
      return { x: `W-w-${margin}`, y: `H-h-${margin}` };
  }
}
