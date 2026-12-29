import type { AuditedElement } from '../measurement/a11y-audit';

/**
 * Live DOM collection for the a11y audit (UX §8, TODO row 43): walks a
 * rendered surface and feeds `a11yAudit` real controls — accessible name
 * (aria-label, aria-labelledby, associated label, title, then visible
 * text), visible text for the voice-control label-in-name rule, target
 * size from layout, and switch-access scan order from effective tab
 * order (positive tabindex jumps ahead of DOM order, which the audit
 * then flags as scanning backwards). Contrast is not measured here, so
 * collected elements carry no contrast ratio and that rule stays with
 * the theme contrast audit. Structural DOM types keep the collector
 * unit-testable without a browser; a real Document/Element satisfies
 * them directly.
 */
export interface AuditableElementLike {
  tagName: string;
  id?: string;
  textContent?: string | null;
  disabled?: boolean;
  hidden?: boolean;
  labels?: ArrayLike<{ textContent?: string | null }> | null;
  ownerDocument?: {
    getElementById(id: string): { textContent?: string | null } | null;
  } | null;
  getAttribute(name: string): string | null;
  getBoundingClientRect(): { width: number; height: number };
  closest?(selector: string): unknown;
}

export interface AuditableRootLike {
  querySelectorAll(selector: string): ArrayLike<AuditableElementLike>;
}

export const AUDITABLE_SELECTOR = [
  'button',
  'a[href]',
  'input',
  'select',
  'textarea',
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="treeitem"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="slider"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const FIELD_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

function collapse(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

function labelText(el: AuditableElementLike): string {
  const labels = el.labels ? Array.from(el.labels) : [];
  return collapse(labels.map((label) => collapse(label.textContent)).join(' '));
}

function labelledByText(el: AuditableElementLike): string {
  const ids = collapse(el.getAttribute('aria-labelledby')).split(' ').filter(Boolean);
  if (!ids.length || !el.ownerDocument) return '';
  return collapse(
    ids.map((id) => collapse(el.ownerDocument?.getElementById(id)?.textContent)).join(' '),
  );
}

function visibleText(el: AuditableElementLike): string {
  if (FIELD_TAGS.has(el.tagName)) {
    const type = el.getAttribute('type');
    if (type === 'submit' || type === 'button' || type === 'reset')
      return collapse(el.getAttribute('value'));
    // The visible label beside a field is what voice control speaks.
    return labelText(el);
  }
  return collapse(el.textContent).slice(0, 80);
}

function accessibleName(el: AuditableElementLike, visible: string): string {
  return (
    collapse(el.getAttribute('aria-label')) ||
    labelledByText(el) ||
    labelText(el) ||
    collapse(el.getAttribute('title')) ||
    visible
  );
}

function isRendered(el: AuditableElementLike): boolean {
  if (el.disabled || el.hidden) return false;
  if (el.tagName === 'INPUT' && el.getAttribute('type') === 'hidden') return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  if (el.closest?.('[aria-hidden="true"]')) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export function collectAuditedElements(root: AuditableRootLike): AuditedElement[] {
  const found = Array.from(root.querySelectorAll(AUDITABLE_SELECTOR)).filter(isRendered);
  // Effective tab order: positive tabindex first (ascending, DOM order
  // breaks ties), then everything else in DOM order. Scan order is the
  // rank in that sequence; the array itself stays in DOM order so the
  // audit sees positive-tabindex jumps as backwards scanning.
  const tabIndex = (el: AuditableElementLike) => {
    const raw = Number.parseInt(el.getAttribute('tabindex') ?? '', 10);
    return Number.isFinite(raw) ? raw : 0;
  };
  const scanRank = new Map<AuditableElementLike, number>();
  [...found]
    .sort((a, b) => {
      const ta = tabIndex(a);
      const tb = tabIndex(b);
      if (ta > 0 && tb > 0) return ta - tb;
      if (ta > 0) return -1;
      if (tb > 0) return 1;
      return 0;
    })
    .forEach((el, index) => {
      scanRank.set(el, index + 1);
    });
  return found.map((el, index) => {
    const visible = visibleText(el);
    const rect = el.getBoundingClientRect();
    return {
      id: el.getAttribute('data-testid') || el.id || `${el.tagName.toLowerCase()}[${index}]`,
      accessibleName: accessibleName(el, visible),
      ...(visible ? { visibleText: visible } : {}),
      scanOrder: scanRank.get(el) ?? index + 1,
      widthPx: Math.round(rect.width),
      heightPx: Math.round(rect.height),
    };
  });
}
