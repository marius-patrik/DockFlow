import { describe, expect, test } from 'bun:test';
import { APP_VERSION } from '../../src/lib/help/app-version';
import {
  buildDiagnosticsBundle,
  redactDiagnosticsText,
} from '../../src/lib/help/diagnostics-bundle';
import { WHATS_NEW } from '../../src/lib/help/whats-new';

describe('diagnostics bundle', () => {
  test('carries environment and surface state only', () => {
    const bundle = buildDiagnosticsBundle(
      {
        userAgent: 'Mozilla/5.0',
        language: 'en',
        online: true,
        viewportWidth: 1600,
        viewportHeight: 1000,
        activePanelId: 'files',
        openPanelCount: 3,
      },
      new Date('2026-12-27T18:00:00Z'),
    );
    expect(bundle.app).toBe('dockflow');
    expect(bundle.version).toBe(APP_VERSION);
    expect(bundle.generatedAt).toBe('2026-12-27T18:00:00.000Z');
    expect(bundle.viewport).toEqual({ width: 1600, height: 1000 });
    expect(Object.keys(bundle)).not.toContain('email');
    expect(Object.keys(bundle)).not.toContain('settings');
  });

  test('redacts email, tokens, secrets and home paths from free text', () => {
    const redacted = redactDiagnosticsText(
      'mail me at patrik@example.com, Bearer abc.def-123, key sk-1234567890abcdef, ' +
        'hash 0123456789abcdef0123456789abcdef, file /home/patrik/secret.txt and C:\\Users\\patrik\\x',
    );
    expect(redacted).not.toContain('patrik@example.com');
    expect(redacted).not.toContain('abc.def-123');
    expect(redacted).not.toContain('sk-1234567890abcdef');
    expect(redacted).not.toContain('0123456789abcdef0123456789abcdef');
    expect(redacted).not.toContain('/home/patrik');
    expect(redacted).not.toContain('C:\\Users\\patrik');
  });
});

describe("what's new", () => {
  test('entries are newest first with a surface each', () => {
    const dates = WHATS_NEW.map((entry) => entry.date);
    expect(dates).toEqual([...dates].sort().reverse());
    for (const entry of WHATS_NEW) expect(entry.surface.length).toBeGreaterThan(0);
  });
});
