import { describe, expect, test } from 'bun:test';
import { classifyUpdate } from '../../scripts/classify-update';

describe('classifyUpdate', () => {
  test('client-only applies via HMR, no restarts', () => {
    expect(
      classifyUpdate([
        'packages/client/src/components/Foo.tsx',
        'packages/client/src/i18n/en/part-01.ts',
      ]),
    ).toEqual({
      clientOnly: true,
      apiRestart: false,
      dbPush: false,
      install: false,
      devRestart: false,
    });
  });
  test('server change restarts api only, no db push', () => {
    const c = classifyUpdate(['packages/server/src/auth.ts', 'packages/client/src/panels/X.tsx']);
    expect(c.apiRestart).toBe(true);
    expect(c.dbPush).toBe(false);
    expect(c.devRestart).toBe(false);
    expect(c.clientOnly).toBe(false);
  });
  test('schema pushes db and restarts api; deps install', () => {
    expect(classifyUpdate(['packages/server/src/db/schema.ts']).dbPush).toBe(true);
    expect(classifyUpdate(['packages/server/src/db/migrations/0006_next.sql']).dbPush).toBe(true);
    expect(classifyUpdate(['bun.lock']).install).toBe(true);
    expect(classifyUpdate(['packages/client/package.json']).install).toBe(true);
    expect(classifyUpdate(['packages/server/package.json']).apiRestart).toBe(true);
    expect(classifyUpdate(['rsbuild.config.ts']).devRestart).toBe(true);
  });
});
