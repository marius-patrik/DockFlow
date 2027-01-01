import { describe, expect, test } from 'bun:test';
import {
  type AllowlistableClass,
  checkAccessibleNames,
  checkFocusTransition,
  DEFAULT_ALLOWLIST,
  evaluateOracle,
  normaliseDetail,
  type OracleEvent,
  parseTrpcErrors,
  validateAllowlist,
} from '../../explorer/oracle';

const classes = (events: OracleEvent[], options?: Parameters<typeof evaluateOracle>[1]) =>
  evaluateOracle(events, options).findings.map((finding) => finding.class);

describe('explorer oracle: planted errors per class', () => {
  test('console error and warning are both findings; log/info are ignored', () => {
    const verdict = evaluateOracle([
      { kind: 'console', level: 'error', text: 'TypeError: x is not a function' },
      { kind: 'console', level: 'warning', text: 'Each child in a list should have a unique key' },
      { kind: 'console', level: 'warn', text: 'deprecated prop used' },
      { kind: 'console', level: 'log', text: 'hello' },
      { kind: 'console', level: 'info', text: 'ready' },
    ]);
    expect(verdict.findings.map((f) => f.class)).toEqual([
      'console-error',
      'console-warning',
      'console-warning',
    ]);
    expect(verdict.ignored).toBe(2);
  });

  test('pageerror and unhandledrejection are findings', () => {
    expect(
      classes([
        { kind: 'pageerror', message: 'ReferenceError: panel is not defined' },
        { kind: 'unhandledrejection', reason: 'Error: save failed' },
      ]),
    ).toEqual(['pageerror', 'unhandledrejection']);
  });

  test('network status >= 400 and requestfailed are findings', () => {
    expect(
      classes([
        { kind: 'response', url: 'http://127.0.0.1:5173/api/files', status: 500, method: 'GET' },
        { kind: 'response', url: 'http://127.0.0.1:5173/api/files', status: 200, method: 'GET' },
        {
          kind: 'requestfailed',
          url: 'http://127.0.0.1:5173/api/upload',
          failureText: 'net::ERR_CONNECTION_REFUSED',
          method: 'POST',
        },
      ]),
    ).toEqual(['network-status', 'request-failed']);
  });

  test('tRPC error payload inside HTTP 200 batch is a finding per procedure', () => {
    const body = JSON.stringify([
      { result: { data: { ok: true } } },
      {
        error: {
          message: 'database is locked',
          code: -32603,
          data: { code: 'INTERNAL_SERVER_ERROR', httpStatus: 500, path: 'files.list' },
        },
      },
      {
        error: {
          message: 'no such workspace',
          code: -32004,
          data: { code: 'NOT_FOUND', httpStatus: 404, path: 'workspace.get' },
        },
      },
    ]);
    const verdict = evaluateOracle([
      {
        kind: 'response',
        url: 'http://127.0.0.1:5173/api/trpc/panel.open,files.list,workspace.get?batch=1',
        status: 200,
        method: 'GET',
        bodyText: body,
      },
    ]);
    expect(verdict.findings.map((f) => f.class)).toEqual(['trpc-error', 'trpc-error']);
    expect(verdict.findings[0]?.detail).toContain('files.list');
    expect(verdict.findings[0]?.detail).toContain('INTERNAL_SERVER_ERROR');
    expect(verdict.findings[1]?.detail).toContain('workspace.get');
  });

  test('tRPC single (non-batch) error payload is a finding; success is clean', () => {
    expect(
      classes([
        {
          kind: 'response',
          url: 'http://127.0.0.1:5173/api/trpc/settings.save',
          status: 200,
          method: 'POST',
          bodyText: JSON.stringify({
            error: { message: 'invalid input', data: { code: 'BAD_REQUEST', httpStatus: 400 } },
          }),
        },
      ]),
    ).toEqual(['trpc-error']);
    expect(
      evaluateOracle([
        {
          kind: 'response',
          url: 'http://127.0.0.1:5173/api/trpc/settings.save',
          status: 200,
          method: 'POST',
          bodyText: JSON.stringify({ result: { data: { saved: true } } }),
        },
      ]).findings,
    ).toEqual([]);
  });

  test('batch procedure names fall back to the URL list order', () => {
    const errors = parseTrpcErrors(
      'http://x/api/trpc/a.one,b.two?batch=1',
      JSON.stringify([{ result: { data: 1 } }, { error: { message: 'boom' } }]),
    );
    expect(errors).toEqual([{ procedure: 'b.two', message: 'boom' }]);
  });

  test('malformed or uncaptured tRPC body fails closed', () => {
    expect(
      classes([
        {
          kind: 'response',
          url: 'http://x/api/trpc/files.list',
          status: 200,
          bodyText: '<html>proxy error</html>',
        },
      ]),
    ).toEqual(['trpc-error']);
    expect(
      classes([{ kind: 'response', url: 'http://x/api/trpc/files.list', status: 200 }]),
    ).toEqual(['trpc-error']);
    expect(parseTrpcErrors('http://x/api/trpc/a', '{"nope":true}')).toBeNull();
  });

  test('tRPC error status with payload is not double-counted as network', () => {
    const verdict = evaluateOracle([
      {
        kind: 'response',
        url: 'http://x/api/trpc/files.list',
        status: 500,
        bodyText: JSON.stringify({
          error: { message: 'boom', data: { code: 'INTERNAL_SERVER_ERROR', httpStatus: 500 } },
        }),
      },
    ]);
    expect(verdict.findings.map((f) => f.class)).toEqual(['trpc-error']);
    expect(verdict.suppressed.map((s) => s.suppressedBy)).toEqual(['duplicate-of-trpc']);
  });

  test('console mirror of a network failure is a duplicate, not a second finding', () => {
    const verdict = evaluateOracle([
      { kind: 'response', url: 'http://x/api/files', status: 503, method: 'GET' },
      {
        kind: 'console',
        level: 'error',
        text: 'Failed to load resource: the server responded with a status of 503 (Service Unavailable)',
      },
    ]);
    expect(verdict.findings.map((f) => f.class)).toEqual(['network-status']);
    expect(verdict.suppressed.map((s) => s.suppressedBy)).toEqual(['duplicate-of-network']);
    // Without the network event, the mirror stands on its own.
    expect(
      classes([
        {
          kind: 'console',
          level: 'error',
          text: 'Failed to load resource: the server responded with a status of 503',
        },
      ]),
    ).toEqual(['console-error']);
  });
});

describe('explorer oracle: allowlist is narrow and justified', () => {
  test('default allowlist validates and every entry carries a justification', () => {
    expect(() => validateAllowlist(DEFAULT_ALLOWLIST)).not.toThrow();
    expect(DEFAULT_ALLOWLIST.map((entry) => entry.id)).toEqual([
      'resize-observer-loop',
      'dev-server-hmr',
      'favicon-404',
      'auth-session-probe-401',
      'request-aborted',
    ]);
    for (const entry of DEFAULT_ALLOWLIST) expect(entry.justification).toMatch(/\.$/);
  });

  test('justified suppressions are reported, never silent', () => {
    const verdict = evaluateOracle([
      { kind: 'console', level: 'error', text: 'ResizeObserver loop limit exceeded' },
      { kind: 'response', url: 'http://x/favicon.ico', status: 404, method: 'GET' },
      { kind: 'response', url: 'http://x/api/auth/get-session', status: 401, method: 'GET' },
      { kind: 'requestfailed', url: 'http://x/api/files', failureText: 'net::ERR_ABORTED' },
    ]);
    expect(verdict.findings).toEqual([]);
    expect(verdict.suppressed.map((s) => s.suppressedBy)).toEqual([
      'favicon-404',
      'auth-session-probe-401',
      'request-aborted',
      'resize-observer-loop',
    ]);
    for (const suppressed of verdict.suppressed) expect(suppressed.justification).toMatch(/\.$/);
  });

  test('allowlist entries do not stretch beyond their justification', () => {
    // favicon 500, other auth failures, blocked-by-client, near-miss
    // ResizeObserver text: all still findings.
    expect(
      classes([
        { kind: 'response', url: 'http://x/favicon.ico', status: 500, method: 'GET' },
        { kind: 'response', url: 'http://x/api/auth/sign-in/email', status: 401, method: 'POST' },
        { kind: 'response', url: 'http://x/api/auth/get-session', status: 500, method: 'GET' },
        {
          kind: 'requestfailed',
          url: 'http://x/api/files',
          failureText: 'net::ERR_BLOCKED_BY_CLIENT',
        },
        { kind: 'console', level: 'error', text: 'ResizeObserver loop limit exceeded in panel' },
      ]),
    ).toEqual([
      'network-status',
      'network-status',
      'network-status',
      'request-failed',
      'console-error',
    ]);
  });

  test('HMR noise is suppressed only in dev, never in the sandbox', () => {
    const event: OracleEvent = { kind: 'console', level: 'warning', text: '[vite] hot updated' };
    expect(classes([event])).toEqual(['console-warning']);
    expect(classes([event], { environment: 'dev' })).toEqual([]);
  });

  test('unjustified, over-broad or never-allowlistable entries are rejected', () => {
    const base = {
      id: 'x',
      classes: ['console-error'] as AllowlistableClass[],
      pattern: /^specific noise$/,
      justification: 'a'.repeat(50),
    };
    expect(() => validateAllowlist([{ ...base, justification: 'noise' }])).toThrow('justification');
    expect(() => validateAllowlist([{ ...base, pattern: /.*/ }])).toThrow('too broad');
    expect(() =>
      validateAllowlist([
        {
          id: 'y',
          // Deliberately invalid: pageerror can never be allowlisted.
          classes: ['pageerror'] as never,
          pattern: /^boom$/,
          justification: 'a'.repeat(50),
        },
      ]),
    ).toThrow('never be allowlisted');
    expect(() =>
      evaluateOracle([], {
        allowlist: [{ id: 'z', classes: ['console-error'], justification: 'a'.repeat(50) }],
      }),
    ).toThrow('pattern or pathPattern');
  });
});

describe('explorer oracle: fingerprints and dedupe', () => {
  test('same bug with volatile ids fingerprints identically and dedupes', () => {
    const verdict = evaluateOracle([
      {
        kind: 'pageerror',
        message: 'save failed for 3f6b2a10-1234-4abc-9def-0123456789ab at 2026-12-31T02:00:00Z',
      },
      {
        kind: 'pageerror',
        message: 'save failed for 9aaaaaaa-1234-4abc-9def-0123456789ab at 2026-12-31T03:00:00Z',
      },
      { kind: 'pageerror', message: 'a different bug' },
    ]);
    expect(verdict.findings).toHaveLength(2);
    expect(verdict.findings[0]?.occurrences).toBe(2);
    expect(verdict.findings[0]?.fingerprint).toStartWith('pageerror:');
    expect(normaliseDetail('GET http://127.0.0.1:5173/api/files?id=42 failed')).toBe(
      'GET http://127.0.0.1/api/files failed',
    );
  });
});

describe('explorer oracle: a11y invariants', () => {
  test('interactive elements without an accessible name are findings', () => {
    const findings = checkAccessibleNames([
      { role: 'button', name: 'Save', path: 'main > button "Save"' },
      { role: 'button', name: '  ', path: 'main > toolbar > button' },
      { role: 'link', path: 'main > link' },
      { role: 'textbox', name: 'Search files' },
      { role: 'checkbox', disabled: true },
      { role: 'heading', name: '' },
      { role: 'button', name: '', hidden: true },
    ]);
    expect(findings.map((f) => f.class)).toEqual([
      'a11y-accessible-name',
      'a11y-accessible-name',
      'a11y-accessible-name',
    ]);
    expect(findings[0]?.detail).toContain('main > toolbar > button');
  });

  test('focus lost to body, disconnected or hidden focus are findings', () => {
    const before = { elementId: 'click:button:Save#0', role: 'button', name: 'Save' };
    expect(checkFocusTransition(before, { role: 'body' }).map((f) => f.class)).toEqual([
      'a11y-focus-lost',
    ]);
    expect(checkFocusTransition(before, null)).toHaveLength(1);
    expect(checkFocusTransition(before, { elementId: 'x', connected: false })).toHaveLength(1);
    expect(checkFocusTransition(before, { elementId: 'x', hidden: true })).toHaveLength(1);
    // Moving between real elements, starting from body, and an explicitly
    // justified return to body are all fine.
    expect(
      checkFocusTransition(before, { elementId: 'click:button:Cancel#0', role: 'button' }),
    ).toEqual([]);
    expect(checkFocusTransition({ role: 'body' }, { role: 'body' })).toEqual([]);
    expect(
      checkFocusTransition(before, { role: 'body' }, { allowFocusToBodyReason: 'dialog closed' }),
    ).toEqual([]);
    expect(
      checkFocusTransition(before, { role: 'body' }, { allowFocusToBodyReason: '  ' }),
    ).toHaveLength(1);
  });
});
