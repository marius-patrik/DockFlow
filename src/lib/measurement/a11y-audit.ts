/** Automated a11y audit (§23): names, target size, contrast per element. */
export interface AuditedElement {
  id: string;
  accessibleName: string;
  widthPx: number;
  heightPx: number;
  contrastRatio: number;
  largeText?: boolean;
}

export interface A11yFinding {
  id: string;
  rule: 'accessible-name' | 'target-size' | 'contrast';
  detail: string;
}

export function a11yAudit(elements: AuditedElement[]): A11yFinding[] {
  const findings: A11yFinding[] = [];
  for (const el of elements) {
    if (!el.accessibleName.trim())
      findings.push({ id: el.id, rule: 'accessible-name', detail: 'missing accessible name' });
    if (el.widthPx < 24 || el.heightPx < 24)
      findings.push({
        id: el.id,
        rule: 'target-size',
        detail: `target ${el.widthPx}×${el.heightPx}px below 24×24`,
      });
    const min = el.largeText ? 3 : 4.5;
    if (el.contrastRatio < min)
      findings.push({
        id: el.id,
        rule: 'contrast',
        detail: `contrast ${el.contrastRatio}:1 below ${min}:1`,
      });
  }
  return findings;
}
