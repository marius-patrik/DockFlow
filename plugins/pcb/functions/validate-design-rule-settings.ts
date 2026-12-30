import type { BoardDesignSetup } from './board-setup';
import { normalizeDesignRuleSettings } from './normalize-design-rule-settings';

export function validateDesignRuleSettings(setup: BoardDesignSetup): string[] {
  const settings = normalizeDesignRuleSettings(setup.designRules);
  const problems: string[] = [];
  const classNames = new Set(setup.netClasses.map((netClass) => netClass.name));
  for (const name of Object.keys(settings.teardrops.perNetClass))
    if (!classNames.has(name)) problems.push(`Teardrop override for unknown net class ${name}`);
  for (const name of Object.keys(settings.viaProtection.perNetClass))
    if (!classNames.has(name))
      problems.push(`Via protection override for unknown net class ${name}`);
  const profileNames = new Set<string>();
  for (const profile of settings.tuningProfiles) {
    if (profileNames.has(profile.name)) problems.push(`Duplicate tuning profile ${profile.name}`);
    profileNames.add(profile.name);
    for (const name of profile.netClasses)
      if (!classNames.has(name))
        problems.push(`Tuning profile ${profile.name} references unknown net class ${name}`);
  }
  for (const netClass of setup.netClasses)
    if (netClass.colour !== undefined && !/^#[0-9a-f]{6}$/i.test(netClass.colour))
      problems.push(`Net class ${netClass.name} colour ${netClass.colour} is not #rrggbb`);
  return problems;
}
