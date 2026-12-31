import type { BoardDesignSetup } from './board-setup';
import type { NetDisplay } from './design-rule-settings';
import { resolveNetClass } from './resolve-net-class';

export function resolveNetDisplay(setup: BoardDesignSetup, net: string): NetDisplay {
  const netClass = resolveNetClass(setup, net);
  return {
    netClass: netClass.name,
    colour:
      netClass.colour && /^#[0-9a-f]{6}$/i.test(netClass.colour)
        ? netClass.colour.toLowerCase()
        : null,
    visible: netClass.visible !== false,
  };
}
