import {
  CONTEXT_MENU_CATALOGUE,
  type ContextMenuConfig,
  type ContextMenuTarget,
} from './context-menu';

/** Named config issues for a target; empty array means valid. */
export function validateContextMenuConfig(
  target: ContextMenuTarget,
  config: ContextMenuConfig,
): string[] {
  const issues: string[] = [];
  const available = new Set(
    CONTEXT_MENU_CATALOGUE.filter((c) => c.targets.includes(target)).map((c) => c.id),
  );
  const check = (field: string, ids: string[] | undefined) => {
    const seen = new Set<string>();
    for (const id of ids ?? []) {
      if (!available.has(id)) issues.push(`unknown-id:${field}:${id}`);
      if (seen.has(id)) issues.push(`duplicate-id:${field}:${id}`);
      seen.add(id);
    }
  };
  check('hidden', config.hidden);
  check('order', config.order);
  check('separatorsAfter', config.separatorsAfter);
  for (const id of new Set(config.order ?? [])) {
    if ((config.hidden ?? []).includes(id)) issues.push(`hidden-and-ordered:${id}`);
  }
  return issues;
}
