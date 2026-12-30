import type { BoardDesignSetup, TeardropShape } from './board-setup';
import type { ResolvedTeardrop } from './design-rule-settings';
import { normalizeDesignRuleSettings } from './normalize-design-rule-settings';
import { resolveNetClass } from './resolve-net-class';

/** Precedence: per-pad/per-via on/off > per-net-class shape > global. */
export function resolveTeardropSettings(
  setup: BoardDesignSetup,
  net: string,
  target?: { pad?: string; via?: string },
): ResolvedTeardrop {
  const settings = normalizeDesignRuleSettings(setup.designRules);
  const { perNetClass, perPad, perVia, ...global } = settings.teardrops;
  const className = resolveNetClass(setup, net).name;
  const classOverride = perNetClass[className];
  const merged: TeardropShape = { ...global, ...classOverride };
  if (target?.pad !== undefined && target.pad in perPad)
    return { ...merged, enabled: perPad[target.pad] as boolean, decidedBy: 'pad' };
  if (target?.via !== undefined && target.via in perVia)
    return { ...merged, enabled: perVia[target.via] as boolean, decidedBy: 'via' };
  return { ...merged, decidedBy: classOverride ? 'net-class' : 'global' };
}
