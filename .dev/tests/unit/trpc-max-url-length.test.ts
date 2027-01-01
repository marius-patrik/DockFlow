import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import { TRPC_MAX_URL_LENGTH } from '../../../packages/client/src/lib/trpc-max-url-length';

const root = path.join(import.meta.dir, '../../..');
const read = (relative: string) => readFileSync(path.join(root, relative), 'utf8');

/**
 * Book #1920 smoke shard 0, layout-concurrency: a second context
 * restoring a many-panel layout batched dozens of GET queries
 * (repos.active, git.status, files.list, many files.read, …) into one
 * httpBatchLink URL and the whole batch failed 431 (Request Header
 * Fields Too Large). Both tRPC clients must cap batch URLs from the
 * one canonical constant, safely below the server header limit
 * (Bun.serve configures none, so the runtime/proxy default of
 * 8–16 KiB for the full header block applies, cookies included).
 */
describe('trpc max URL length', () => {
  test('canonical cap stays safely below the header limit', () => {
    expect(TRPC_MAX_URL_LENGTH).toBeGreaterThan(1024);
    expect(TRPC_MAX_URL_LENGTH).toBeLessThanOrEqual(4096);
  });

  test('both clients derive maxURLLength from the canonical constant', () => {
    for (const file of [
      'packages/client/src/App.tsx',
      'packages/client/src/lib/start-client-plugins.ts',
    ]) {
      const source = read(file);
      expect(source).toContain('maxURLLength: TRPC_MAX_URL_LENGTH');
      expect(source).toContain('trpc-max-url-length');
      // No hand-maintained second definition of the cap.
      expect(source).not.toMatch(/maxURLLength:\s*\d/);
    }
  });

  test('a many-panel query burst splits into bounded batch URLs', async () => {
    const urls: string[] = [];
    // biome-ignore lint/suspicious/noExplicitAny: untyped probe client, no router needed
    const client: any = createTRPCClient({
      links: [
        httpBatchLink({
          url: 'http://localhost/api/trpc',
          maxURLLength: TRPC_MAX_URL_LENGTH,
          fetch: async (input) => {
            const url = String(input);
            urls.push(url);
            const count = url.split('?')[0]?.split(',').length ?? 1;
            return new Response(
              JSON.stringify(Array.from({ length: count }, () => ({ result: { data: null } }))),
              { headers: { 'content-type': 'application/json' } },
            );
          },
        }),
      ],
    });
    await Promise.all(
      Array.from({ length: 60 }, (_, index) =>
        client.files.read.query({
          path: `packages/client/src/components/some/deep/path/file-${index}.tsx`,
        }),
      ),
    );
    expect(urls.length).toBeGreaterThan(1);
    for (const url of urls) expect(url.length).toBeLessThanOrEqual(TRPC_MAX_URL_LENGTH);
  });
});
