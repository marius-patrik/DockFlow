import type { Board } from './board';
import type { BoardDesignSetup } from './board-setup';
import { netDelayPs } from './net-delay-ps';
import { normalizeDesignRuleSettings } from './normalize-design-rule-settings';
import { resolveNetDisplay } from './resolve-net-display';
import { resolveViaProtection } from './resolve-via-protection';
import { teardropPlan } from './teardrop-plan';
import { validateDesignRuleSettings } from './validate-design-rule-settings';

export function designRuleSettingsReport(board: Board, setup: BoardDesignSetup) {
  const settings = normalizeDesignRuleSettings(setup.designRules);
  const plan = teardropPlan(board, setup);
  const netName = (netId: number) => board.nets.find((net) => net.id === netId)?.name ?? '';
  const protectionCounts = { front: 0, back: 0, tented: 0, covered: 0, plugged: 0, filled: 0 };
  for (const via of board.vias) {
    const resolved = resolveViaProtection(setup, netName(via.netId));
    if (via.layers.includes('F.Cu')) protectionCounts.front++;
    if (via.layers.includes('B.Cu')) protectionCounts.back++;
    if (resolved.front.tenting || resolved.back.tenting) protectionCounts.tented++;
    if (resolved.front.covering || resolved.back.covering) protectionCounts.covered++;
    if (resolved.front.plugging || resolved.back.plugging) protectionCounts.plugged++;
    if (resolved.front.filling || resolved.back.filling) protectionCounts.filled++;
  }
  return {
    settings,
    problems: validateDesignRuleSettings(setup),
    teardrops: plan,
    teardropCounts: {
      pads: plan.filter((item) => item.kind === 'pad').length,
      vias: plan.filter((item) => item.kind === 'via').length,
    },
    delays: board.nets
      .filter((net) => net.id !== 0)
      .map((net) => netDelayPs(board, setup, net.name)),
    viaProtectionCounts: protectionCounts,
    hiddenNetClasses: setup.netClasses
      .filter((netClass) => netClass.visible === false)
      .map((netClass) => netClass.name),
    netDisplay: board.nets
      .filter((net) => net.id !== 0)
      .map((net) => ({ net: net.name, ...resolveNetDisplay(setup, net.name) })),
  };
}
