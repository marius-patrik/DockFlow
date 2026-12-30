/**
 * Frozen acceptance tests — spec-derived, hash-pinned in manifest.yaml.
 * Sources: .agents/notes/plans/context-bus.md (caps, sensitive exclusion).
 */
import { describe, expect, test } from 'bun:test';
import { capContextItem } from '../../../packages/client/src/lib/cap-context-item';
import { capContextItems } from '../../../packages/client/src/lib/cap-context-items';
import { contextBodyBytes } from '../../../packages/client/src/lib/context-body-bytes';
import {
  CONTEXT_ITEM_CAP_BYTES,
  CONTEXT_SEND_CAP_BYTES,
} from '../../../packages/client/src/lib/context-bus-core';
import { isSensitiveContextItem } from '../../../packages/client/src/lib/is-sensitive-context-item';
import { makeContextItem } from '../../../packages/client/src/lib/make-context-item';

const item = (body: string, path?: string) =>
  makeContextItem({
    kind: 'file',
    label: 'x',
    source: { panelId: 'files', targetType: 'file' },
    ref: path ? { path } : undefined,
    body,
  });

describe('context bus spec', () => {
  test('caps are 64KiB per item, 256KiB per send', () => {
    expect(CONTEXT_ITEM_CAP_BYTES).toBe(64 * 1024);
    expect(CONTEXT_SEND_CAP_BYTES).toBe(256 * 1024);
  });

  test('oversized item is truncated to cap with marker + metadata', () => {
    const capped = capContextItem(item('a'.repeat(200_000)));
    expect(contextBodyBytes(capped.body)).toBeLessThanOrEqual(CONTEXT_ITEM_CAP_BYTES);
    expect(capped.body).toContain('[truncated:');
    expect(capped.truncated?.originalBytes).toBe(200_000);
  });

  test('whole send fits the send cap', () => {
    const capped = capContextItems(Array.from({ length: 8 }, () => item('b'.repeat(60_000))));
    const total = capped.reduce((s, i) => s + contextBodyBytes(i.body), 0);
    expect(total).toBeLessThanOrEqual(CONTEXT_SEND_CAP_BYTES);
  });

  test('sensitive sources never become context', () => {
    expect(isSensitiveContextItem(item('x', '.env'))).toBe(true);
    expect(isSensitiveContextItem(item('x', 'config/.env.local'))).toBe(true);
    expect(isSensitiveContextItem(item('x', 'data/secrets.db'))).toBe(true);
    expect(isSensitiveContextItem(item('x', '.env.example'))).toBe(false);
    expect(isSensitiveContextItem(item('x', 'packages/client/src/index.ts'))).toBe(false);
  });
});
