import type { BoardDesignSetup, NetClass } from './board-setup';
import { defaultNetClass } from './default-net-class';
import { netPatternMatches } from './net-pattern-matches';

/** Membership beats pattern; higher priority wins; Default is the floor. */
export function resolveNetClass(setup: BoardDesignSetup, net: string): NetClass {
  const byPriority = [...setup.netClasses].sort((a, b) => b.priority - a.priority);
  const member = byPriority.find((netClass) => netClass.members.includes(net));
  if (member) return member;
  const patterned = byPriority.find((netClass) =>
    netClass.patterns.some((pattern) => netPatternMatches(pattern, net)),
  );
  if (patterned) return patterned;
  return setup.netClasses.find((netClass) => netClass.name === 'Default') ?? defaultNetClass();
}
