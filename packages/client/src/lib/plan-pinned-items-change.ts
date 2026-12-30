import type { PinnedItemRef, PinnedItemsChangePlan } from '@dockflow/lib/github-discovery';
import { pinnedItemsProfileUrl } from './pinned-items-profile-url';
import { validatePinnedSelection } from './validate-pinned-selection';

/**
 * Prepared, fail-closed pin/unpin handoff (PLAN row 89). GitHub
 * GraphQL exposes `pinnedItems`/`pinnableItems`/
 * `viewerCanChangePinnedItems`/`pinnedItemsRemaining` read-only —
 * there is no mutation to change pins, so this validates the desired
 * selection against the live state (viewer may change, at most six,
 * every id currently pinned or pinnable, public items only) and
 * returns the exact pin/unpin diff plus web steps. It never claims
 * a pin changed.
 */
export function planPinnedItemsChange(input: {
  login: string;
  hostname?: string | undefined;
  viewerCanChange: boolean;
  pinned: PinnedItemRef[];
  pinnable: PinnedItemRef[];
  desiredIds: string[];
}): PinnedItemsChangePlan {
  const profileUrl = pinnedItemsProfileUrl(input.login, input.hostname);
  const errors: string[] = [];
  if (!input.viewerCanChange)
    errors.push(`The signed-in viewer cannot change pinned items for ${input.login}.`);
  const selection = validatePinnedSelection(input.desiredIds);
  if (!selection.ok && selection.reason) errors.push(selection.reason);
  const known = new Map([...input.pinned, ...input.pinnable].map((item) => [item.id, item]));
  for (const id of input.desiredIds) {
    const item = known.get(id);
    if (!item) errors.push(`Item ${id} is not pinned or pinnable for ${input.login}.`);
    else if (item.private) errors.push(`Only public items can be pinned: ${item.label}.`);
  }
  const desired = new Set(input.desiredIds);
  const pinnedIds = new Set(input.pinned.map((item) => item.id));
  const toPin = input.desiredIds
    .filter((id) => !pinnedIds.has(id))
    .map((id) => known.get(id))
    .filter((item): item is PinnedItemRef => item != null);
  const toUnpin = input.pinned.filter((item) => !desired.has(item.id));
  const ok = errors.length === 0;
  return {
    changeSupportedViaApi: false,
    ok,
    errors,
    reason:
      'GitHub GraphQL exposes pinned/pinnable items but no mutation to change pins; pinning is web-only.',
    profileUrl,
    toPin: ok ? toPin : [],
    toUnpin: ok ? toUnpin : [],
    resulting: ok
      ? input.desiredIds
          .map((id) => known.get(id))
          .filter((item): item is PinnedItemRef => item != null)
      : [],
    resultingCount: input.desiredIds.length,
    remainingAfter: Math.max(0, 6 - input.desiredIds.length),
    steps: ok
      ? [
          `Open ${profileUrl}`,
          'Click "Customize your pins".',
          ...toPin.map((item) => `Select ${item.label} to pin it.`),
          ...toUnpin.map((item) => `Deselect ${item.label} to unpin it.`),
          'Save the selection; at most six public repositories/gists stay pinned.',
        ]
      : [],
  };
}
