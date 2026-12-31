/**
 * Agent permission scope (UX checklist §20 Chat/agents, TODO row 63):
 * an ACP permission option states its own scope in `kind`
 * (allow_once / allow_always / reject_once / reject_always). Classify
 * it so the request can say exactly what each choice covers and which
 * choices the agent remembers, instead of showing bare agent labels.
 * Returns the i18n key under `panelUx.*` describing that scope.
 */
export type PermissionScope =
  'allow-once' | 'allow-always' | 'reject-once' | 'reject-always' | 'unknown';

export interface PermissionOptionScope {
  scope: PermissionScope;
  /** True when the agent remembers this choice for later requests. */
  remembered: boolean;
  labelKey:
    | 'permissionScopeAllowOnce'
    | 'permissionScopeAllowAlways'
    | 'permissionScopeRejectOnce'
    | 'permissionScopeRejectAlways'
    | 'permissionScopeUnknown';
}

const BY_KIND: Record<string, PermissionOptionScope> = {
  allow_once: { scope: 'allow-once', remembered: false, labelKey: 'permissionScopeAllowOnce' },
  allow_always: {
    scope: 'allow-always',
    remembered: true,
    labelKey: 'permissionScopeAllowAlways',
  },
  reject_once: { scope: 'reject-once', remembered: false, labelKey: 'permissionScopeRejectOnce' },
  reject_always: {
    scope: 'reject-always',
    remembered: true,
    labelKey: 'permissionScopeRejectAlways',
  },
};

export function permissionOptionScope(kind: unknown, name?: unknown): PermissionOptionScope {
  if (typeof kind === 'string') {
    const known = BY_KIND[kind.trim().toLowerCase().replaceAll('-', '_')];
    if (known) return known;
  }
  // Agents that omit `kind` still name the scope in the label.
  if (typeof name === 'string') {
    const label = name.toLowerCase();
    const reject = label.includes('reject') || label.includes('deny') || label.includes('refuse');
    if (label.includes('always')) {
      return reject ? BY_KIND.reject_always! : BY_KIND.allow_always!;
    }
    if (label.includes('once') || label.includes('this time')) {
      return reject ? BY_KIND.reject_once! : BY_KIND.allow_once!;
    }
  }
  return { scope: 'unknown', remembered: false, labelKey: 'permissionScopeUnknown' };
}
