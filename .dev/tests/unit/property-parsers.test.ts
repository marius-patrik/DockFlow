import { describe, expect, test } from 'bun:test';
import { issueBranchName, parseGithubRemote } from '@dockflow/lib/github-remote';
import * as fc from 'fast-check';
import { issueBranchName, parseGithubRemote } from '../../../plugins/forge/functions/github-remote';

/** Property tests (fast-check, P0 #54): parsers never throw, round-trip. Seeded for replay. */
fc.configureGlobal({ seed: 20261228, numRuns: 200 });
describe('property: parseGithubRemote', () => {
  test('never throws on arbitrary strings', async () => {
    await fc.assert(
      fc.property(fc.string(), (s: string) => {
        const r = parseGithubRemote(s);
        expect(r === null || (r.owner.length > 0 && r.name.length > 0)).toBe(true);
      }),
    );
  });
  test('round-trips owner/name through https and ssh forms', async () => {
    const seg = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9._-]{0,30}$/);
    await fc.assert(
      fc.property(seg, seg, (owner: string, name: string) => {
        expect(parseGithubRemote(`https://github.com/${owner}/${name}`)).toEqual({ owner, name });
        expect(parseGithubRemote(`git@github.com:${owner}/${name}.git`)).toEqual({ owner, name });
      }),
    );
  });
});

describe('property: issueBranchName', () => {
  test('always a valid kebab branch suffix', async () => {
    await fc.assert(
      fc.property(fc.nat(), fc.string(), (n: number, title: string) => {
        expect(issueBranchName(n, title)).toMatch(
          new RegExp(`^issue-${n}(-[a-z0-9]+(-[a-z0-9]+)*)?$`),
        );
      }),
    );
  });
});
