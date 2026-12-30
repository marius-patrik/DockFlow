import { describe, expect, test } from 'bun:test';
import { resolveTaskDependencies } from '../../../packages/client/src/lib/tasks/resolve-task-dependencies';

describe('resolveTaskDependencies', () => {
  test('no dependencies: the target alone', () => {
    const resolved = resolveTaskDependencies([{ label: 'build' }], 'build');
    expect(resolved).toEqual({ waves: [['build']], order: ['build'], issues: [] });
  });

  test('string dependsOn and a chain run dependency-first, target last', () => {
    const resolved = resolveTaskDependencies(
      [
        { label: 'app', dependsOn: 'compile' },
        { label: 'compile', dependsOn: ['codegen'] },
        { label: 'codegen' },
        { label: 'unrelated', dependsOn: 'missing' },
      ],
      'app',
    );
    expect(resolved.waves).toEqual([['codegen'], ['compile'], ['app']]);
    expect(resolved.order).toEqual(['codegen', 'compile', 'app']);
    expect(resolved.issues).toEqual([]);
  });

  test('parallel dependencies share a wave; diamond deps run once', () => {
    const resolved = resolveTaskDependencies(
      [
        { label: 'app', dependsOn: ['lint', 'compile'] },
        { label: 'lint', dependsOn: 'codegen' },
        { label: 'compile', dependsOn: ['codegen'] },
        { label: 'codegen' },
      ],
      'app',
    );
    expect(resolved.waves).toEqual([['codegen'], ['lint', 'compile'], ['app']]);
    expect(resolved.order).toEqual(['codegen', 'lint', 'compile', 'app']);
  });

  test('dependsOrder sequence serialises dependencies and their subtrees', () => {
    const resolved = resolveTaskDependencies(
      [
        { label: 'app', dependsOn: ['first', 'second'], dependsOrder: 'sequence' },
        { label: 'first' },
        { label: 'second', dependsOn: 'prep' },
        { label: 'prep' },
      ],
      'app',
    );
    expect(resolved.waves).toEqual([['first'], ['prep'], ['second'], ['app']]);
  });

  test('sequence with a shared dependency does not fabricate a cycle', () => {
    const resolved = resolveTaskDependencies(
      [
        { label: 'app', dependsOn: ['a', 'b'], dependsOrder: 'sequence' },
        { label: 'a', dependsOn: 'shared' },
        { label: 'b', dependsOn: 'shared' },
        { label: 'shared' },
      ],
      'app',
    );
    expect(resolved.waves).toEqual([['shared'], ['a'], ['b'], ['app']]);
    expect(resolved.issues).toEqual([]);
  });

  test('duplicate and blank dependsOn entries are dropped', () => {
    const resolved = resolveTaskDependencies(
      [{ label: 'app', dependsOn: [' build ', 'build', ''] }, { label: 'build' }],
      'app',
    );
    expect(resolved.order).toEqual(['build', 'app']);
  });

  test('unknown target and unknown dependency fail closed', () => {
    const unknownTarget = resolveTaskDependencies([{ label: 'build' }], 'nope');
    expect(unknownTarget.order).toEqual([]);
    expect(unknownTarget.issues.map((issue) => issue.code)).toEqual(['unknown-task']);

    const unknownDep = resolveTaskDependencies(
      [{ label: 'app', dependsOn: ['build', 'ghost'] }, { label: 'build' }],
      'app',
    );
    expect(unknownDep.waves).toEqual([]);
    expect(unknownDep.order).toEqual([]);
    expect(unknownDep.issues).toEqual([
      {
        code: 'unknown-dependency',
        message: '"app" depends on unknown task "ghost"',
        label: 'app',
      },
    ]);
  });

  test('cycles and self-dependencies fail closed with the cycle named', () => {
    const cycle = resolveTaskDependencies(
      [
        { label: 'a', dependsOn: 'b' },
        { label: 'b', dependsOn: 'a' },
      ],
      'a',
    );
    expect(cycle.order).toEqual([]);
    expect(cycle.issues[0]?.code).toBe('dependency-cycle');
    expect(cycle.issues[0]?.message).toContain('a -> b -> a');

    const self = resolveTaskDependencies([{ label: 'a', dependsOn: 'a' }], 'a');
    expect(self.order).toEqual([]);
    expect(self.issues[0]?.code).toBe('dependency-cycle');
  });

  test('duplicate labels and invalid dependsOrder fail closed', () => {
    const duplicate = resolveTaskDependencies([{ label: 'build' }, { label: 'build' }], 'build');
    expect(duplicate.order).toEqual([]);
    expect(duplicate.issues.map((issue) => issue.code)).toEqual(['duplicate-label']);

    const invalid = resolveTaskDependencies(
      [{ label: 'app', dependsOn: 'build', dependsOrder: 'whenever' }, { label: 'build' }],
      'app',
    );
    expect(invalid.order).toEqual([]);
    expect(invalid.issues.map((issue) => issue.code)).toEqual(['invalid-depends-order']);
  });
});
