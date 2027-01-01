import type { ProbeInput } from '../../packages/client/src/lib/geometry-probe/probe-types';
import type { Page } from './geometry-probe-headless';
import { collectInputInPage } from './geometry-probe-headless-collect-input-in-page';

/**
 * Lazy profile layers + sidebar chunks re-resolve after load: collect
 * until the shell structure (regions, pinned surface, tokens) is
 * stable across two reads, so a half-mounted shell never reads as a
 * profile with no rail.
 */
export async function collectStableInput(page: Page): Promise<ProbeInput | undefined> {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  let input: ProbeInput | undefined;
  let lastSignature = '';
  for (let attempt = 0; attempt < 60; attempt++) {
    const next = (await page.evaluate(collectInputInPage).catch(() => undefined)) as
      | ProbeInput
      | undefined;
    if (next) {
      const signature = JSON.stringify([
        next.spacing,
        next.mainGap,
        next.regions.map((r) => [r.id, r.elements.length]),
        next.pinned?.kind ?? null,
        next.pinned?.buttons.length ?? 0,
        Boolean(next.shellRoot),
        Boolean(next.mainCard),
      ]);
      input = next;
      if (signature === lastSignature && next.regions.length + (next.pinned ? 1 : 0) > 0) break;
      lastSignature = signature;
    }
    await page.waitForTimeout(500);
  }
  return input;
}
