import { describe, expect, test } from 'bun:test';
import {
  createPluginContext,
  definePlugin,
  enablePlugin,
  type PluginContext,
  PluginService,
  PluginState,
} from '@dockflow/lib/plugin';

// Cordis spike + facade proof (issue #570): provider/consumer
// cooperation through the facade only — consumer waits pending while
// its service is absent, activates when the provider enables,
// unloads when the provider disables, reloads on re-enable.

class Greeter extends PluginService {
  constructor(ctx: PluginContext) {
    super(ctx, 'greeter');
  }
  greet(): string {
    return 'hello';
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('cordis facade', () => {
  test('consumer pending -> active -> pending -> active as provider toggles', async () => {
    const ctx = createPluginContext();
    const events: string[] = [];
    const consumer = definePlugin({
      name: 'consumer',
      inject: ['greeter'],
      apply: (c) => {
        events.push(`up:${(c as PluginContext & { greeter: Greeter }).greeter.greet()}`);
        return () => events.push('down');
      },
    });
    const consumerHandle = enablePlugin(ctx, consumer);
    await settle();
    expect(consumerHandle.state).toBe(PluginState.pending);
    expect(events).toEqual([]);

    const provider = definePlugin({
      name: 'provider',
      apply: (c) => new Greeter(c),
    });
    const providerHandle = enablePlugin(ctx, provider);
    await providerHandle;
    await settle();
    expect(consumerHandle.state).toBe(PluginState.active);
    expect(events).toEqual(['up:hello']);

    await providerHandle.dispose();
    await settle();
    expect(consumerHandle.state).toBe(PluginState.pending);
    expect(events).toEqual(['up:hello', 'down']);

    const providerHandle2 = enablePlugin(ctx, provider);
    await providerHandle2;
    await settle();
    expect(consumerHandle.state).toBe(PluginState.active);
    expect(events).toEqual(['up:hello', 'down', 'up:hello']);

    await consumerHandle.dispose();
    await providerHandle2.dispose();
    expect(events).toEqual(['up:hello', 'down', 'up:hello', 'down']);
  });

  test('config is validated through the Standard Schema contract', async () => {
    const ctx = createPluginContext();
    const seen: number[] = [];
    const plugin = definePlugin<{ count: number }>({
      name: 'counted',
      config: {
        '~standard': {
          version: 1,
          vendor: 'dockflow-test',
          validate: (value: unknown) =>
            typeof value === 'object' &&
            value !== null &&
            typeof (value as { count?: unknown }).count === 'number'
              ? { value: value as { count: number } }
              : { issues: [{ message: 'count must be a number' }] },
        },
      },
      apply: (_ctx, config) => {
        seen.push(config.count);
      },
    });
    const handle = enablePlugin(ctx, plugin, { count: 3 });
    await handle;
    expect(seen).toEqual([3]);
    await handle.dispose();
  });

  test('definePlugin rejects an empty name', () => {
    expect(() => definePlugin({ name: '  ', apply: () => {} })).toThrow(
      'definePlugin: name must be a non-empty plugin id',
    );
  });
});
