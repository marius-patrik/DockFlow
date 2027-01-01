import { describe, expect, test } from 'bun:test';
import { trackSashDrag } from '../../../packages/client/src/lib/layout/track-sash-drag';

/**
 * #1857: the empty secondary panel/sidebar hint is a React overlay
 * sized from the store mirror, but Dockview's shell splitviews never
 * fire onDidLayoutChange for edge sash drags — so the hint stayed at
 * its pre-drag size/centre and the persisted size went stale. The
 * layout wiring mirrors geometry from sash pointer events instead:
 * a move callback per pointermove during the drag, and an end
 * callback exactly once on release/cancel (final sync + persist),
 * with no listener left behind.
 */
describe('sash drag tracking (#1857)', () => {
  const fakeWindow = () => new EventTarget() as unknown as Window;

  test('moves during the drag, ends once on release, then goes quiet', () => {
    const win = fakeWindow();
    let moves = 0;
    let ends = 0;
    trackSashDrag(
      win,
      () => moves++,
      () => ends++,
    );
    win.dispatchEvent(new Event('pointermove'));
    win.dispatchEvent(new Event('pointermove'));
    expect(moves).toBe(2);
    expect(ends).toBe(0);
    win.dispatchEvent(new Event('pointerup'));
    expect(ends).toBe(1);
    // Listeners are gone: later pointer traffic is not a drag.
    win.dispatchEvent(new Event('pointermove'));
    win.dispatchEvent(new Event('pointerup'));
    win.dispatchEvent(new Event('pointercancel'));
    expect(moves).toBe(2);
    expect(ends).toBe(1);
  });

  test('pointercancel ends the drag the same way', () => {
    const win = fakeWindow();
    let moves = 0;
    let ends = 0;
    trackSashDrag(
      win,
      () => moves++,
      () => ends++,
    );
    win.dispatchEvent(new Event('pointermove'));
    win.dispatchEvent(new Event('pointercancel'));
    expect(moves).toBe(1);
    expect(ends).toBe(1);
    win.dispatchEvent(new Event('pointermove'));
    expect(moves).toBe(1);
  });
});
