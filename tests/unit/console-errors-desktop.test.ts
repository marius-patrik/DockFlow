import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

/**
 * Desktop console dump 2026-12-28 15:28 CET: sign-in 401 (fresh
 * desktop DB, account did not exist yet), then git/files/hosts/lsp
 * tRPC 403 + /api/watch WS failures (registered owner account had
 * host_access=false), github badge 412 every minute, and scramjet
 * "unrewriteurl: unexpected url" for its own inject scripts.
 */
describe('desktop console errors', () => {
  test('machine owner implicitly has host access', () => {
    const hostAccess = read('src/server/host-access.ts');
    expect(hostAccess).toContain('isMachineOwner');
    expect(hostAccess).toContain("from './machine-owner'");
    // Owner rule lives outside assistant.ts to avoid an import cycle.
    const owner = read('src/server/machine-owner.ts');
    expect(owner).toContain('DOCKFLOW_OWNER_EMAIL');
    expect(read('src/server/assistant.ts')).toContain("from './machine-owner'");
  });

  test('github unread badge answers empty when not connected', () => {
    const notifications = read('src/server/github-search-notifications.ts');
    const badge = notifications.slice(notifications.indexOf('githubUnreadNotificationCount'));
    expect(badge).toContain('PRECONDITION_FAILED');
    expect(badge).toContain('return { count: 0, capped: false }');
  });

  test('scramjet masks its own asset paths, query strings included', () => {
    for (const file of ['public/scramjet/inject.js', 'public/scramjet/sw.js']) {
      const source = read(file);
      expect(source).toContain("'/scramjet/transport.js'");
      expect(source).toContain("'/scramjet/inject.js'");
      expect(source).toContain("'/api/browser/assets/scramjet.js'");
    }
  });
});
