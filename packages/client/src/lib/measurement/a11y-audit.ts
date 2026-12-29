import { normalizeLabelText } from './normalize-label-text';

/** Automated a11y audit (§23): names, target size, contrast per element,
 * plus voice-control labels (§8: visible text starts the accessible name,
 * WCAG label-in-name) and switch-access scanning order sanity. */
export interface AuditedElement {
  id: string;
  accessibleName: string;
  widthPx: number;
  heightPx: number;
  /** Measured contrast; absent when the collector cannot measure it
   * (live DOM collection), and the contrast rule then stays silent. */
  contrastRatio?: number;
  largeText?: boolean;
  /** Text the user sees on the control; voice control speaks this. */
  visibleText?: string;
  /** Switch-access scan position; DOM order is the array order. */
  scanOrder?: number;
}

export interface A11yFinding {
  id: string;
  rule: 'accessible-name' | 'target-size' | 'contrast' | 'voice-label' | 'scan-order';
  detail: string;
}

export function a11yAudit(elements: AuditedElement[]): A11yFinding[] {
  const findings: A11yFinding[] = [];
  const seenScanOrders = new Set<number>();
  let highestScanOrder = -Infinity;
  for (const el of elements) {
    if (!el.accessibleName.trim())
      findings.push({ id: el.id, rule: 'accessible-name', detail: 'missing accessible name' });
    const visible = normalizeLabelText(el.visibleText ?? '');
    if (visible) {
      const name = normalizeLabelText(el.accessibleName);
      if (!name.startsWith(visible))
        findings.push({
          id: el.id,
          rule: 'voice-label',
          detail: name.includes(visible)
            ? `accessible name "${el.accessibleName}" contains visible text "${el.visibleText}" but does not start with it; voice control speaks the visible text first`
            : `accessible name "${el.accessibleName}" does not contain visible text "${el.visibleText}"; voice control cannot target it by what the user sees`,
        });
    }
    if (el.scanOrder !== undefined) {
      if (seenScanOrders.has(el.scanOrder))
        findings.push({
          id: el.id,
          rule: 'scan-order',
          detail: `scan order ${el.scanOrder} is used by more than one control; switch scanning cannot tell them apart`,
        });
      else if (el.scanOrder < highestScanOrder)
        findings.push({
          id: el.id,
          rule: 'scan-order',
          detail: `scan order ${el.scanOrder} goes backwards against DOM order; switch scanning would jump around the surface`,
        });
      seenScanOrders.add(el.scanOrder);
      highestScanOrder = Math.max(highestScanOrder, el.scanOrder);
    }
    if (el.widthPx < 24 || el.heightPx < 24)
      findings.push({
        id: el.id,
        rule: 'target-size',
        detail: `target ${el.widthPx}×${el.heightPx}px below 24×24`,
      });
    const min = el.largeText ? 3 : 4.5;
    if (el.contrastRatio !== undefined && el.contrastRatio < min)
      findings.push({
        id: el.id,
        rule: 'contrast',
        detail: `contrast ${el.contrastRatio}:1 below ${min}:1`,
      });
  }
  return findings;
}
