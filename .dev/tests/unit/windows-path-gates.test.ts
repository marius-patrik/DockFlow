import { describe, expect, test } from 'bun:test';
import { evaluateQuarantine, findSkips } from '../../scripts/flaky-quarantine';
import {
  findingsByFile,
  isGated as highlightIsGated,
  scanSource as highlightScanSource,
} from '../../scripts/highlight-surfaces';
import { checkFile, targetZone, violationKey, zoneOf } from '../../scripts/import-boundaries';
import { isScannedSourceFile } from '../../scripts/one-function/is-scanned-source-file';
import { toPosixPath } from '../../scripts/posix-path';
import { isNonConsumptionFile } from '../../scripts/settings-dead-keys';
import {
  isGated as silentCatchIsGated,
  scanSource as silentCatchScanSource,
} from '../../scripts/silent-catch';
import { isStylingExcluded } from '../../scripts/styling-ratchet';

/** Windows enumeration (globSync/readdir/relative on the desktop
 * runner) returns backslash paths; gate scopes, exclusions,
 * baselines and registries are POSIX. Every static-shard gate must
 * give the identical verdict for the Windows spelling of a path —
 * before normalization, vendor exclusions silently stopped
 * excluding (theme/styling/highlight false failures) while scope
 * checks silently stopped matching (silent-catch ungated,
 * client->server relative imports missed). */
const win = (posix: string) => posix.replaceAll('/', '\\');

describe('windows path normalization for static gates', () => {
  test('toPosixPath converts separators and leaves POSIX paths unchanged', () => {
    expect(toPosixPath(win('packages/client/src/App.tsx'))).toBe('packages/client/src/App.tsx');
    expect(toPosixPath('packages/client/src/App.tsx')).toBe('packages/client/src/App.tsx');
  });

  test('import boundaries: plugin self-import is clean, cross-plugin and client->server still fail', () => {
    const diagram = win('plugins/diagram/components/FlowPanel.tsx');
    expect(
      checkFile(diagram, "import { x } from '@dockflow/plugin-diagram/functions/model';"),
    ).toEqual([]);
    expect(
      checkFile(
        win('plugins/diagram/functions/a.ts'),
        "import { x } from '@dockflow/plugin-sheet/functions/model';",
      ),
    ).toHaveLength(1);
    expect(
      checkFile(
        win('packages/client/src/components/Foo.tsx'),
        "import { x } from '../../../server/src/trpc';",
      ),
    ).toHaveLength(1);
    expect(zoneOf(win('packages/lib/src/parse-yaml.ts'))).toBe('core');
    expect(targetZone(win('packages/client/src/lib/x.ts'), '../../../server/src/trpc')).toBe(
      'server',
    );
    expect(
      violationKey({
        file: win('packages/client/src/lib/x.ts'),
        line: 1,
        specifier: 'node:fs',
        rule: 'client runtime-imports node',
      }),
    ).toBe('packages/client/src/lib/x.ts -> node:fs');
  });

  test('styling exclusions hold for vendor, i18n and token-definition files', () => {
    expect(isStylingExcluded(win('packages/client/src/components/hairline/x.tsx'))).toBe(true);
    expect(isStylingExcluded(win('packages/client/src/components/react-bits/x.tsx'))).toBe(true);
    expect(isStylingExcluded(win('packages/client/src/i18n/en.ts'))).toBe(true);
    expect(isStylingExcluded(win('packages/lib/src/theme-registry.ts'))).toBe(true);
    expect(isStylingExcluded(win('packages/client/src/components/Foo.tsx'))).toBe(false);
  });

  test('highlight gate scopes and finding identity are POSIX', () => {
    expect(highlightIsGated(win('packages/client/src/components/Foo.tsx'))).toBe(true);
    expect(highlightIsGated(win('plugins/diagram/components/Foo.tsx'))).toBe(true);
    const findings = highlightScanSource(
      win('packages/client/src/components/Foo.tsx'),
      "const cls = active && 'bg-accent';",
    );
    expect(findings).toHaveLength(1);
    expect(findingsByFile(findings)).toEqual({
      'packages/client/src/components/Foo.tsx': 1,
    });
  });

  test('silent-catch gate scopes match and findings carry POSIX paths', () => {
    expect(silentCatchIsGated(win('packages/client/src/lib/x.ts'))).toBe(true);
    expect(silentCatchIsGated(win('plugins/diagram/functions/x.ts'))).toBe(true);
    const findings = silentCatchScanSource(
      win('packages/client/src/lib/x.ts'),
      'try { f(); } catch {}',
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.file).toBe('packages/client/src/lib/x.ts');
  });

  test('settings non-consumption files stay non-consumption', () => {
    expect(isNonConsumptionFile(win('packages/lib/src/settings-schema.ts'))).toBe(true);
    expect(isNonConsumptionFile(win('packages/client/src/i18n/en.ts'))).toBe(true);
    expect(isNonConsumptionFile(win('packages/client/src/lib/settings.ts'))).toBe(false);
  });

  test('flaky quarantine registry matches Windows-enumerated skips', () => {
    const skips = findSkips(
      win('.dev/tests/unit/a.test.ts'),
      "test.skip('flaky thing', () => {});",
    );
    expect(skips[0]?.file).toBe('.dev/tests/unit/a.test.ts');
    const verdict = evaluateQuarantine(
      [
        {
          file: '.dev/tests/unit/a.test.ts',
          test: 'flaky thing',
          owner: 'percy',
          reason: 'regression fixture',
          added: '2026-12-30',
          expires: '2027-01-05',
        },
      ],
      skips,
      '2026-12-30',
    );
    expect(verdict.violations).toEqual([]);
    expect(verdict.ok).toBe(true);
  });

  test('one-function scope excludes vendor and dependency trees', () => {
    expect(isScannedSourceFile(win('packages/client/src/components/hairline/x.tsx'))).toBe(false);
    expect(isScannedSourceFile(win('packages/client/node_modules/x/index.ts'))).toBe(false);
    expect(isScannedSourceFile(win('packages/client/src/components/Foo.tsx'))).toBe(true);
  });
});
