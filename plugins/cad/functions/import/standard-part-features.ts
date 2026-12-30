import type { CadFeature } from '../../cad-types';
import { hexSketch } from './hex-sketch';
import { CAD_STANDARD_PARTS, STANDARD_DIMENSIONS } from './standard-parts';

/**
 * Generate a standard part as an editable feature program.
 * `lengthMm` is shank/pin length where the part has one.
 */
export function standardPartFeatures(
  partId: string,
  size: string,
  lengthMm = 20,
  idPrefix = 'std',
): { name: string; features: CadFeature[] } {
  const dims = STANDARD_DIMENSIONS[size.toUpperCase()];
  const part = CAD_STANDARD_PARTS.find((entry) => entry.id === partId);
  if (!dims || !part) throw new Error(`Unknown standard part ${partId} ${size}`);
  const length = Math.min(Math.max(lengthMm, dims.d), 500);
  const name = `${part.label} ${size.toUpperCase()}${partId.includes('screw') || partId === 'hex-bolt' || partId === 'dowel-pin' ? `×${length}` : ''} (${part.standard})`;
  const cylinder = (
    id: string,
    featureName: string,
    radius: number,
    height: number,
    centreZ: number,
    operation: 'new' | 'join' | 'cut',
  ): CadFeature => ({
    id: `${idPrefix}-${id}`,
    kind: 'primitive',
    name: featureName,
    shape: 'cylinder',
    size: [radius, height, 0],
    origin: [0, 0, centreZ],
    operation,
  });
  switch (partId) {
    case 'socket-head-cap-screw': {
      const top = length + dims.headH;
      const socketDepth = dims.headH * 0.55;
      return {
        name,
        features: [
          cylinder('shank', 'Shank', dims.d / 2, length, length / 2, 'new'),
          cylinder('head', 'Head', dims.headD / 2, dims.headH, length + dims.headH / 2, 'join'),
          hexSketch(`${idPrefix}-socket-sketch`, 'Hex socket profile', dims.socket),
          {
            id: `${idPrefix}-socket`,
            kind: 'extrude',
            name: 'Hex socket',
            sketchId: `${idPrefix}-socket-sketch`,
            // Two-sided prism spanning [top-socketDepth, top+1].
            depth: top + 1,
            extent: 'two-sided',
            depth2: -(top - socketDepth),
            operation: 'cut',
          },
        ],
      };
    }
    case 'hex-bolt':
      return {
        name,
        features: [
          cylinder('shank', 'Shank', dims.d / 2, length, length / 2, 'new'),
          hexSketch(`${idPrefix}-head-sketch`, 'Hex head profile', dims.hex),
          {
            id: `${idPrefix}-head`,
            kind: 'extrude',
            name: 'Hex head',
            sketchId: `${idPrefix}-head-sketch`,
            depth: length + dims.headH * 0.7,
            extent: 'two-sided',
            depth2: -length,
            operation: 'join',
          },
        ],
      };
    case 'hex-nut':
      return {
        name,
        features: [
          hexSketch(`${idPrefix}-nut-sketch`, 'Hex profile', dims.hex),
          {
            id: `${idPrefix}-nut`,
            kind: 'extrude',
            name: 'Hex body',
            sketchId: `${idPrefix}-nut-sketch`,
            depth: dims.nutH,
            operation: 'new',
          },
          cylinder(
            'hole',
            'Thread hole (cosmetic)',
            dims.d / 2,
            dims.nutH + 2,
            dims.nutH / 2,
            'cut',
          ),
        ],
      };
    case 'flat-washer':
      return {
        name,
        features: [
          cylinder('disc', 'Washer disc', dims.washerD / 2, dims.washerT, dims.washerT / 2, 'new'),
          cylinder(
            'hole',
            'Centre hole',
            (dims.d + 0.4) / 2,
            dims.washerT + 2,
            dims.washerT / 2,
            'cut',
          ),
        ],
      };
    case 'dowel-pin':
      return {
        name,
        features: [cylinder('pin', 'Pin', dims.d / 2, length, length / 2, 'new')],
      };
    default:
      throw new Error(`Unknown standard part ${partId}`);
  }
}
