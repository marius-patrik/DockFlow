import { describe, expect, test } from 'bun:test';
import {
  bumpManifestDependency,
  dependabotFixBranchName,
  dependabotFixPrText,
} from '../../../plugins/forge/functions/github-dependabot-fix';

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

  test('requirements matches the whole PEP 503 name, never a prefix sibling', () => {
    expect(bump('requirements.txt', 'requests-foo>=2.0\n', 'requests', '2.32.0')).toMatchObject({
      ok: false,
    });
    const normalised = bump('requirements.txt', 'zope_interface==5.0\n', 'zope.interface', '5.1');
    expect(normalised).toMatchObject({ ok: true, from: '==5.0', to: '==5.1' });
    if (normalised.ok) expect(normalised.content).toBe('zope_interface==5.1\n');
  });

  test('non-registry pins refuse plainly instead of being re-sourced', () => {
    const cases: Array<[string, string, string, string]> = [
      ['package.json', '{"dependencies":{"lodash":"workspace:*"}}', 'lodash', '4.17.21'],
      ['requirements.txt', 'flask @ https://example.com/flask.whl\n', 'flask', '3.0'],
      ['requirements.txt', 'flask==2.0 \\\n    --hash=sha256:abc\n', 'flask', '3.0'],
      ['Gemfile', "gem 'rails', git: 'https://github.com/rails/rails'\n", 'rails', '7.1.0'],
      [
        'Cargo.toml',
        '[dependencies]\nserde = { git = "https://github.com/serde-rs/serde", version = "1.0" }\n',
        'serde',
        '1.0.200',
      ],
      ['Cargo.toml', '[dependencies]\nserde.workspace = true\n', 'serde', '1.0.200'],
      [
        'go.mod',
        'replace example.com/mod => example.com/fork v1.0.0\n',
        'example.com/mod',
        '1.2.4',
      ],
    ];
    for (const [manifest, content, pkg, version] of cases) {
      const result = bump(manifest, content, pkg, version);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason.length).toBeGreaterThan(0);
    }
  });

  test('cargo bumps only dependency tables, incl. renamed and own-table forms', () => {
    const pkgVersion = bump(
      'Cargo.toml',
      '[package]\nversion = "0.1"\n[dependencies]\nversion = "1.0"\n',
      'version',
      '2.0',
    );
    expect(pkgVersion).toMatchObject({ ok: true, from: '1.0', to: '2.0' });
    if (pkgVersion.ok) {
      expect(pkgVersion.content).toContain('[package]\nversion = "0.1"');
      expect(pkgVersion.content).toContain('[dependencies]\nversion = "2.0"');
    }
    expect(
      bump(
        'Cargo.toml',
        '[dependencies]\nmyserde = { version = "1.0", package = "serde" }\n',
        'serde',
        '1.0.200',
      ),
    ).toMatchObject({ ok: true, to: '1.0.200' });
    expect(
      bump('Cargo.toml', '[dependencies.serde]\nversion = "1.0"\n', 'serde', '1.0.200'),
    ).toMatchObject({ ok: true, to: '1.0.200' });
  });

  test('gemfile gains a constraint and drops conflicting later constraints', () => {
    const unconstrained = bump('Gemfile', "gem 'rails', require: false\n", 'rails', '7.1.0');
    expect(unconstrained).toMatchObject({ ok: true, from: '(unconstrained)', to: '~> 7.1.0' });
    if (unconstrained.ok) {
      expect(unconstrained.content).toBe("gem 'rails', '~> 7.1.0', require: false\n");
    }
    const multi = bump('Gemfile', "gem 'rails', '>= 7.0', '< 8'\n", 'rails', '8.1.0');
    expect(multi).toMatchObject({ ok: true, to: '~> 8.1.0' });
    if (multi.ok) expect(multi.content).toBe("gem 'rails', '~> 8.1.0'\n");
  });

  test('nested npm overrides bump in place', () => {
    expect(bump('package.json', '{"overrides":{"express":{"lodash":"^4.17.20"}}}')).toMatchObject({
      ok: true,
      to: '^4.17.21',
    });
    expect(bump('package.json', '{"overrides":{"lodash":{".":"^4.17.20"}}}')).toMatchObject({
      ok: true,
      to: '^4.17.21',
    });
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
    // No `..`, trailing dot or trailing `.lock` component (git ref rules).
    expect(dependabotFixBranchName('..', '1.0')).toBe('dockflow/dependabot-1.0');
    expect(dependabotFixBranchName('pkg', '1.0.')).toBe('dockflow/dependabot-pkg-1.0');
    expect(dependabotFixBranchName('pkg', '1.0.lock')).toBe('dockflow/dependabot-pkg-1.0');
    expect(dependabotFixBranchName('pkg', 'v1..2')).toBe('dockflow/dependabot-pkg-v1.2');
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
