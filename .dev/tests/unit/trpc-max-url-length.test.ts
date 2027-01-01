import { describe, expect, test } from 'bun:test';
import { createDockflowTrpcClient } from '../../../packages/client/src/lib/create-dockflow-trpc-client';
import { TRPC_MAX_URL_LENGTH } from '../../../packages/client/src/lib/trpc-max-url-length';

/**
 * Book #1920 smoke shard 0, layout-concurrency: a second context
 * restoring a many-panel layout batched dozens of GET queries
 * (repos.active, git.status, files.list, many files.read, …) into one
 * httpBatchLink URL and the whole batch failed 431 (Request Header
 * Fields Too Large). The one client construction
 * (createDockflowTrpcClient, used by the shell App and plugin
 * startup) caps batch URLs at the canonical TRPC_MAX_URL_LENGTH,
 * safely below the server header limit (Bun.serve configures none,
 * so the runtime/proxy default of 8–16 KiB for the full header
 * block applies, cookies included), and tRPC splits a large burst
 * into several bounded requests instead of failing them all.
 */
describe('trpc max URL length', () => {
  test('canonical cap is exactly 2000, safely below the header limit', () => {
    expect(TRPC_MAX_URL_LENGTH).toBe(2000);
  });

  test('a many-panel query burst splits into bounded batch URLs', async () => {
    const urls: string[] = [];
    const client = createDockflowTrpcClient({
      url: 'http://localhost/api/trpc',
      fetch: async (input) => {
        const url = String(input);
        urls.push(url);
        const count = new URL(url).pathname.split('/').at(-1)?.split(',').length ?? 1;
        return new Response(
          JSON.stringify(
            Array.from({ length: count }, () => ({
              result: {
                data: {
                  path: 'stub.tsx',
                  content: 'stub-content',
                  encoding: 'utf8',
                  language: 'typescript',
                },
              },
            })),
          ),
          { headers: { 'content-type': 'application/json' } },
        );
      },
    });
    const results = await Promise.all(
      Array.from({ length: 60 }, (_, index) =>
        client.files.read.query({
          path: `packages/client/src/components/some/deep/path/file-${index}.tsx`,
        }),
      ),
    );
    // Every query resolves, in order, with the stubbed payload.
    expect(results.map((result) => result.content)).toEqual(
      Array.from({ length: 60 }, () => 'stub-content'),
    );
    // The burst splits into exactly these batch sizes, every
    // procedure accounted for exactly once.
    const batchSizes = urls.map(
      (url) => new URL(url).pathname.split('/').at(-1)?.split(',').length ?? 0,
    );
    expect(batchSizes).toEqual([16, 16, 16, 12]);
    // Every request URL stays within the canonical cap, and the
    // longest one proves the cap is what split the burst (a single
    // unbounded batch would be far longer).
    expect(urls.map((url) => url.length <= TRPC_MAX_URL_LENGTH)).toEqual(urls.map(() => true));
    expect(Math.max(...urls.map((url) => url.length))).toBeGreaterThan(1024);
  });
});
