import { describe, expect, test } from 'bun:test';
import { judgeBiomeIgnores } from '../../scripts/judge-biome-ignores';
import { parseBiomeIgnores } from '../../scripts/parse-biome-ignores';

const entry = {
  file: 'packages/client/src/a.tsx',
  rule: 'lint/a11y/noStaticElementInteractions',
  reason: 'drop target; keyboard path is the button inside',
};

describe('biome-ignore named allowlist', () => {
  test('parses rule and reason from line and JSX comments', () => {
    const found = parseBiomeIgnores(
      'packages/client/src/a.tsx',
      [
        `// biome-ignore lint/a11y/noStaticElementInteractions: ${entry.reason}`,
        '{/* biome-ignore lint/security/noDangerouslySetInnerHtml: generated SVG */}',
      ].join('\n'),
    );
    expect(found).toEqual([
      entry,
      {
        file: 'packages/client/src/a.tsx',
        rule: 'lint/security/noDangerouslySetInnerHtml',
        reason: 'generated SVG',
      },
    ]);
  });

  test('listed suppression is justified, unlisted and stale are named', () => {
    const extra = {
      file: 'packages/client/src/b.tsx',
      rule: 'lint/style/useNamingConvention',
      reason: 'spec',
    };
    const stale = {
      file: 'packages/client/src/c.tsx',
      rule: 'lint/a11y/useMediaCaption',
      reason: 'lyrics',
    };
    const verdict = judgeBiomeIgnores([entry, extra], [entry, stale]);
    expect(verdict.justified).toEqual([entry]);
    expect(verdict.unlisted).toEqual([extra]);
    expect(verdict.stale).toEqual([stale]);
  });

  test('count covers that many identical suppressions, no more', () => {
    const verdict = judgeBiomeIgnores([entry, entry, entry], [{ ...entry, count: 2 }]);
    expect(verdict.justified).toEqual([entry, entry]);
    expect(verdict.unlisted).toEqual([entry]);
    expect(verdict.stale).toEqual([]);
  });

  test('suppression without a reason is unlisted even if file and rule match', () => {
    const verdict = judgeBiomeIgnores([{ ...entry, reason: '' }], [entry]);
    expect(verdict.unlisted).toEqual([{ ...entry, reason: '' }]);
    expect(verdict.stale).toEqual([entry]);
  });
});
