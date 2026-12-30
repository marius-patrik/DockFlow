import { describe, expect, test } from 'bun:test';
import { isGated } from '../../scripts/silent-catch-is-gated';
import { scanSource } from '../../scripts/silent-catch-scan-source';
import { summarize } from '../../scripts/summarize';

/**
 * The silent-catch scanner finds failures that vanish —
 * empty catch, constant-fallback catch, `.catch(() => undefined)`,
 * unhandled `void` fire-and-forget — and accepts the triaged forms:
 * surfaced via report/log/throw, `ignoreCaughtError` with its reason,
 * cleanup-only handling, and reason comments at the site.
 */
describe('silent-catch scanner', () => {
  test('finds each silent shape with its kind and line', () => {
    const findings = scanSource(
      'packages/client/src/lib/example.ts',
      [
        'export function a() { try { f(); } catch {} }',
        'export function b() { try { return g(); } catch { return null; } }',
        'export function c() { return h().catch(() => undefined); }',
        'export function d() { void i(); }',
      ].join('\n'),
    );
    expect(findings.map((f) => [f.line, f.kind])).toEqual([
      [1, 'empty-catch'],
      [2, 'catch-fallback'],
      [3, 'promise-catch-empty'],
      [4, 'void-fire-and-forget'],
    ]);
    expect(summarize(findings)).toEqual({
      'empty-catch': 1,
      'catch-fallback': 1,
      'promise-catch-empty': 1,
      'void-fire-and-forget': 1,
    });
  });

  test('accepts surfaced, reasoned and cleanup handling', () => {
    const findings = scanSource(
      'packages/client/src/lib/example.ts',
      [
        'export function a() { try { f(); } catch (e) { reportCaughtError("a", e); } }',
        'export function b() { try { f(); } catch (e) { ignoreCaughtError("b", e, "expected denial"); } }',
        'export function c() { try { return g(); } catch { return null; } }',
        // c above is silent; the forms below are the triaged ones.
        'export function d() { try { f(); } catch { /* private mode: in-memory only */ } }',
        'export function e() {',
        '  // Best-effort mirror; the server copy stays authoritative.',
        '  try { f(); } catch { return false; }',
        '}',
        'export function f2() { try { f(); } catch { clearTimeout(timer); pending.delete(id); } }',
        'export function g2() { return h().catch((e) => { reportCaughtError("g", e); return null; }); }',
        'export function h2() { void i().catch((e) => reportCaughtError("h", e)); }',
        'export function i2() { fireAndForget("sync", i()); }',
        'export function j() {',
        '  // Fire-and-forget: the poll loop retries on its next tick.',
        '  void i();',
        '}',
        'export function k() { try { f(); } catch (e) { throw new Error("wrapped", { cause: e }); } }',
        'export const l = { send(data: string): void { f(data); } };',
      ].join('\n'),
    );
    expect(findings.map((f) => [f.line, f.kind])).toEqual([[3, 'catch-fallback']]);
  });

  test('then rejection handler and object/array fallbacks are findings', () => {
    const findings = scanSource(
      'packages/server/src/example.ts',
      [
        'export const a = p.then((v) => v, () => []);',
        'export function b() { try { return g(); } catch { return { ok: false }; } }',
        'export const c = p.catch(() => { /* offline: empty list is the UI state */ return []; });',
      ].join('\n'),
    );
    expect(findings.map((f) => [f.line, f.kind])).toEqual([
      [1, 'promise-catch-empty'],
      [2, 'catch-fallback'],
    ]);
  });

  test('gated scopes match by path prefix', () => {
    expect(isGated('packages/lib/src/clipboard/sync-clipboard-add.ts')).toBe(true);
    expect(isGated('packages/client/src/lib/document/links.ts')).toBe(true);
    expect(isGated('packages/client/src/lib/switcher/load-recent-entities.ts')).toBe(true);
    expect(isGated('packages/client/src/lib/save-queue/create-revisioned-save-queue.ts')).toBe(
      true,
    );
    expect(isGated('plugins/browser/functions/browser-url/site-origin.ts')).toBe(true);
    expect(isGated('packages/client/src/lib/diagram/parse-mermaid.ts')).toBe(true);
    expect(isGated('packages/client/src/lib/keybinding-when/evaluate-when-clause.ts')).toBe(true);
    expect(isGated('packages/client/src/lib/remote-servers/connect-remote-server.ts')).toBe(true);
    expect(isGated('packages/client/src/lib/layout/core.ts')).toBe(true);
    expect(isGated('packages/client/src/lib/workbench-options/hot-exit-draft.ts')).toBe(true);
    expect(isGated('packages/client/src/components/agent/agent-view.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/github/explore.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/slide/use-slide-clipboard.ts')).toBe(true);
    expect(isGated('packages/client/src/components/cad/VersionsSection.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/sheet/sheet-view-section.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/video/use-video-window.ts')).toBe(true);
    expect(isGated('packages/client/src/components/document/PdfTools.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/music/music-residency-view.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/Omnibar.tsx')).toBe(true);
    expect(isGated('packages/client/src/components/ui/button.tsx')).toBe(true);
    expect(isGated('packages/client/src/lib/music-radio.ts')).toBe(true);
    expect(isGated('packages/client/src/panels/CadPanel.tsx')).toBe(true);
    expect(isGated('packages/client/src/panels/MusicPanel/music-panel-content.tsx')).toBe(true);
    expect(isGated('packages/client/src/panels/VideoPanel/use-video-panel-open.tsx')).toBe(true);
    expect(isGated('packages/server/src/index.ts')).toBe(true);
    expect(isGated('packages/server/src/music/library-procedures.ts')).toBe(true);
    expect(isGated('packages/client/src/hooks/shell-view-commands.ts')).toBe(true);
    expect(isGated('packages/client/src/App.tsx')).toBe(true);
    expect(isGated('packages/server/src/db/index.ts')).toBe(true);
    expect(isGated('packages/lib/src/plugin/load-plugin-entry.ts')).toBe(true);
  });
});
