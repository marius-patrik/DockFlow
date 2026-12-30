import { AMBIENT, SHARDS } from './typecheck';

/** Generated per-shard tsconfig body (pure, tested). */
export function shardConfig(name: string): object {
  return {
    extends: '../../tsconfig.json',
    compilerOptions: {
      noEmit: true,
      incremental: true,
      tsBuildInfoFile: `./${name}.tsbuildinfo`,
    },
    include: [...new Set([...(SHARDS[name] ?? []), ...AMBIENT])].map((p) => `../../${p}`),
  };
}
