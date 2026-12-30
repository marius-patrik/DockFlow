import { describe, expect, test } from 'bun:test';
import { bumpManifestDependency } from '../../../packages/client/src/lib/bump-manifest-dependency';
import { dependabotFixBranchName } from '../../../packages/client/src/lib/dependabot-fix-branch-name';
import { dependabotFixPrText } from '../../../packages/client/src/lib/dependabot-fix-pr-text';

const bump = (manifestPath: string, content: string, packageName = 'lodash', v = '4.17.21') =>
  bumpManifestDependency({
    ecosystem: 'npm',
    manifestPath,
    content,
    packageName,
    patchedVersion: v,
  });

describe('bumpManifestDependency', () => {
  test('package.json preserves caret and section', () => {
    const result = bump(
      'package.json',
      '{\n  "dependencies": {\n    "lodash": "^4.17.20"\n  }\n}\n',
    );
    expect(result).toMatchObject({ ok: true, from: '^4.17.20', to: '^4.17.21' });
    if (result.ok) expect(result.content).toContain('"lodash": "^4.17.21"');
  });

  test('package.json transitive refusal + already patched', () => {
    expect(bump('package.json', '{"dependencies":{}}')).toMatchObject({ ok: false });
    expect(bump('package.json', '{"dependencies":{"lodash":"^4.17.21"}}')).toMatchObject({
      ok: false,
    });
  });

  test('requirements pin, range and extras', () => {
    const result = bump(
      'requirements.txt',
      'requests[security]>=2.0  # comment\nflask==2.0\n',
      'requests',
      '2.32.0',
    );
    expect(result).toMatchObject({ ok: true, from: '>=2.0', to: '==2.32.0' });
    if (result.ok) expect(result.content).toContain('requests[security]==2.32.0');
  });

  test('cargo string and table forms', () => {
    expect(bump('Cargo.toml', 'serde = "1.0.100"\n', 'serde', '1.0.200')).toMatchObject({
      ok: true,
      to: '1.0.200',
    });
    const table = bump(
      'Cargo.toml',
      'tokio = { version = "~1.0", features = ["full"] }\n',
      'tokio',
      '1.38.0',
    );
    expect(table).toMatchObject({ ok: true, from: '~1.0', to: '~1.38.0' });
  });

  test('go.mod adds v prefix, gemfile and composer', () => {
    expect(
      bump('go.mod', 'require example.com/mod v1.2.3\n', 'example.com/mod', '1.2.4'),
    ).toMatchObject({ ok: true, to: 'v1.2.4' });
    expect(bump('Gemfile', "gem 'rails', '~> 7.0.0'\n", 'rails', '7.1.0')).toMatchObject({
      ok: true,
      to: '~> 7.1.0',
    });
    expect(
      bump(
        'composer.json',
        '{"require":{"guzzlehttp/guzzle":"^7.0"}}',
        'guzzlehttp/guzzle',
        '7.8.0',
      ),
    ).toMatchObject({ ok: true, to: '^7.8.0' });
  });

  test('unsupported manifest refuses plainly', () => {
    const result = bump('pom.xml', '<project/>', 'x', '1');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('pom.xml');
  });
});

describe('branch + PR text', () => {
  test('branch slug is ref-safe', () => {
    expect(dependabotFixBranchName('@scope/pkg name', '1.0.0')).toBe(
      'dockflow/dependabot-scope-pkg-name-1.0.0',
    );
  });

  test('PR text names alert, range and advisory', () => {
    const { title, body } = dependabotFixPrText({
      alertNumber: 7,
      packageName: 'lodash',
      ecosystem: 'npm',
      manifestPath: 'package.json',
      vulnerableRange: '< 4.17.21',
      patchedVersion: '4.17.21',
      from: '^4.17.20',
      to: '^4.17.21',
      summary: 'Prototype pollution',
      ghsaId: 'GHSA-xxxx-yyyy-zzzz',
      cveId: 'CVE-2021-23337',
    });
    expect(title).toContain('lodash');
    expect(body).toContain('alert #7');
    expect(body).toContain('GHSA-xxxx-yyyy-zzzz');
    expect(body).toContain('Lockfiles are not regenerated');
  });
});
