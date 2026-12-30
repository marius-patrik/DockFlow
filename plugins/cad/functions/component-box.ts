import type { CadElectronicsComponent, CadElectronicsLink } from '../cad-types';

/** Component body box in mechanical coordinates (placement applied). */
export function componentBox(link: CadElectronicsLink, component: CadElectronicsComponent) {
  const angle = ((link.placement.rotationDeg + component.angleDeg) * Math.PI) / 180;
  const boardAngle = (link.placement.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(boardAngle);
  const sin = Math.sin(boardAngle);
  const cx = link.placement.origin[0] + component.x * cos - component.y * sin;
  const cy = link.placement.origin[1] + component.x * sin + component.y * cos;
  const halfW = component.widthMm / 2;
  const halfH = component.heightMm / 2;
  const extentX = Math.abs(halfW * Math.cos(angle)) + Math.abs(halfH * Math.sin(angle));
  const extentY = Math.abs(halfW * Math.sin(angle)) + Math.abs(halfH * Math.cos(angle));
  const top = component.side === 'top';
  const zBase = link.placement.origin[2] + (top ? 0 : -link.thicknessMm);
  return {
    reference: component.reference,
    min: [cx - extentX, cy - extentY, top ? zBase : zBase - component.bodyHeightMm] as [
      number,
      number,
      number,
    ],
    max: [cx + extentX, cy + extentY, top ? zBase + component.bodyHeightMm : zBase] as [
      number,
      number,
      number,
    ],
  };
}
