import type { BoardDesignSetup, TuningProfile } from './board-setup';
import { normalizeDesignRuleSettings } from './normalize-design-rule-settings';
import { resolveNetClass } from './resolve-net-class';

export function resolveTuningProfile(setup: BoardDesignSetup, net: string): TuningProfile | null {
  const settings = normalizeDesignRuleSettings(setup.designRules);
  const className = resolveNetClass(setup, net).name;
  return settings.tuningProfiles.find((profile) => profile.netClasses.includes(className)) ?? null;
}
