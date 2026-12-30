import { describe, expect, test } from 'bun:test';
import { parseTailscaleUpdateCheck } from '../../../plugins/remote/functions/tailscale/parse-update-check';
import { resolveTailscaleUpdateAction } from '../../../plugins/remote/functions/tailscale/resolve-update-action';

describe('tailscale update check', () => {
  test('already latest', () => {
    const r = parseTailscaleUpdateCheck('already running latest version: 1.78.1');
    expect(r.updateAvailable).toBe(false);
    expect(r.latestVersion).toBe('1.78.1');
  });
  test('update available with arrow versions', () => {
    const r = parseTailscaleUpdateCheck('update available: 1.78.1 -> 1.80.0');
    expect(r).toEqual({
      currentVersion: '1.78.1',
      latestVersion: '1.80.0',
      updateAvailable: true,
    });
  });
  test('version output with latest line', () => {
    const r = parseTailscaleUpdateCheck('1.78.1\n  tailscale commit: abc\n  latest: 1.80.0');
    expect(r.currentVersion).toBe('1.78.1');
    expect(r.latestVersion).toBe('1.80.0');
    expect(r.updateAvailable).toBe(true);
  });
  test('unknown output never fakes up-to-date', () => {
    expect(parseTailscaleUpdateCheck('something broke')).toEqual({
      currentVersion: null,
      latestVersion: null,
      updateAvailable: null,
    });
    expect(parseTailscaleUpdateCheck('')).toEqual({
      currentVersion: null,
      latestVersion: null,
      updateAvailable: null,
    });
  });
});

describe('tailscale update apply action', () => {
  test('managed reinstalls, system uses CLI updater, none is honest', () => {
    expect(resolveTailscaleUpdateAction('managed')).toBe('managed-reinstall');
    expect(resolveTailscaleUpdateAction('system')).toBe('cli-update');
    expect(resolveTailscaleUpdateAction('none')).toBe('not-installed');
  });
});
