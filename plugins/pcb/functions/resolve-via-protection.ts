import type { BoardDesignSetup } from './board-setup';
import type { ResolvedViaProtection } from './design-rule-settings';
import { normalizeDesignRuleSettings } from './normalize-design-rule-settings';
import { resolveNetClass } from './resolve-net-class';

export function resolveViaProtection(setup: BoardDesignSetup, net: string): ResolvedViaProtection {
  const settings = normalizeDesignRuleSettings(setup.designRules);
  const className = resolveNetClass(setup, net).name;
  const override = settings.viaProtection.perNetClass[className];
  return {
    front: { ...settings.viaProtection.front, ...override?.front },
    back: { ...settings.viaProtection.back, ...override?.back },
    decidedBy: override ? 'net-class' : 'global',
  };
}
