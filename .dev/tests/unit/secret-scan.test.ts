import { describe, expect, test } from 'bun:test';
import { credentialFilenameRule } from '../../scripts/credential-filename-rule';
import { findingKey } from '../../scripts/finding-key';
import { isPlaceholderValue } from '../../scripts/is-placeholder-value';
import { scanText } from '../../scripts/scan-text';
import { shannonEntropy } from '../../scripts/shannon-entropy';

// Fake credentials are assembled at runtime so this file itself
// passes the scanner it tests.
const fake = (...parts: string[]) => parts.join('');

describe('secret-scan', () => {
  test('provider token formats are findings, value never in output', () => {
    const token = fake('gh', 'p_', 'A1b2C3d4'.repeat(5));
    const findings = scanText('src/x.ts', `const t = '${token}';`);
    expect(findings.map((f) => f.rule)).toContain('github-token');
    expect(findings.map((f) => f.rule)).toEqual(['github-token']);
    expect(JSON.stringify(findings).split(token)).toHaveLength(1);
    expect(findingKey(findings[0]!)).toMatch(/^github-token:src\/x\.ts:[0-9a-f]{12}$/);
  });

  test('private key needs key material, a bare header label passes', () => {
    const header = fake('-----BEGIN ', 'PRIVATE KEY-----');
    expect(scanText('a.test.ts', `test('${header} label')`)).toEqual([]);
    const body = 'Ab3+/xY9'.repeat(8);
    const findings = scanText('key.txt', `${header}\n${body}\n`);
    expect(findings.map((f) => f.rule)).toEqual(['private-key']);
  });

  test('generic assignment flags high-entropy literals only', () => {
    const value = fake('x9K2', 'mQ7z', 'Lp4R', 'tW8n', 'Bv3s');
    expect(scanText('a.ts', `apiKey: '${value}'`).map((f) => f.rule)).toEqual([
      'generic-assignment',
    ]);
    expect(scanText('a.ts', `apiKey: 'your-api-key-here-1234'`)).toEqual([]);
    expect(scanText('a.ts', `password: process.env.PASSWORD`)).toEqual([]);
    expect(scanText('a.ts', `secret: 'aaaaaaaaaaaaaaaaaaaa1'`)).toEqual([]);
  });

  test('url credentials: remote flagged, localhost dev pair passes', () => {
    const remote = fake('postgres://app:', 's3cr3tValue99', '@db.example.com/app');
    expect(scanText('a.ts', remote).map((f) => f.rule)).toEqual(['url-credentials']);
    expect(scanText('a.ts', 'postgres://dockflow:dockflow@localhost:5432/dockflow')).toEqual([]);
  });

  test('credential filenames', () => {
    expect(credentialFilenameRule('.env')).toBe('tracked-env-file');
    expect(credentialFilenameRule('config/.env.production')).toBe('tracked-env-file');
    expect(credentialFilenameRule('.env.example')).toBeNull();
    expect(credentialFilenameRule('certs/server.pem')).toBe('tracked-credential-file');
    expect(credentialFilenameRule('src/env.ts')).toBeNull();
    expect(scanText('.env', 'A=1')[0]!.rule).toBe('tracked-env-file');
  });

  test('placeholder + entropy helpers', () => {
    expect(isPlaceholderValue('short1')).toBe(true);
    expect(isPlaceholderValue('changeme-please-123456')).toBe(true);
    expect(isPlaceholderValue('x9K2mQ7zLp4RtW8nBv3s')).toBe(false);
    expect(shannonEntropy('aaaa')).toBe(0);
    expect(shannonEntropy('abcd')).toBe(2);
  });

  test('binary content is skipped beyond the filename rule', () => {
    const token = fake('gh', 'p_', 'A1b2C3d4'.repeat(5));
    expect(scanText('a.bin', `\0${token}`)).toEqual([]);
  });
});
