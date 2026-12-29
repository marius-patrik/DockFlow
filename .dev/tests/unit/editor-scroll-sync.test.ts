import { describe, expect, test } from 'bun:test';
import { createEditorScrollSync } from '../../../packages/client/src/lib/editor-scroll-sync/create-editor-scroll-sync';

describe('createEditorScrollSync', () => {
  test('scrolling one split editor aligns the others showing the same file', () => {
    const sync = createEditorScrollSync();
    const applied: number[] = [];
    const first = sync.register('packages/client/src/app.ts', () => {});
    sync.register('packages/client/src/app.ts', (scrollTop) => applied.push(scrollTop));
    sync.register('packages/client/src/other.ts', (scrollTop) => applied.push(-scrollTop));

    first.publish(420);
    expect(applied).toEqual([420]);
  });

  test('the receiving editor echoing the applied position does not bounce back', () => {
    const sync = createEditorScrollSync();
    const back: number[] = [];
    const first = sync.register('packages/client/src/app.ts', (scrollTop) => back.push(scrollTop));
    const second = sync.register('packages/client/src/app.ts', (scrollTop) =>
      second.publish(scrollTop),
    );

    first.publish(300);
    expect(back).toEqual([]);

    // A genuine scroll from the second editor still propagates.
    second.publish(512);
    expect(back).toEqual([512]);
  });

  test('disposing an editor removes it from its file group', () => {
    const sync = createEditorScrollSync();
    const applied: number[] = [];
    const first = sync.register('packages/client/src/app.ts', () => {});
    const second = sync.register('packages/client/src/app.ts', (scrollTop) =>
      applied.push(scrollTop),
    );

    second.dispose();
    first.publish(128);
    expect(applied).toEqual([]);
  });
});
