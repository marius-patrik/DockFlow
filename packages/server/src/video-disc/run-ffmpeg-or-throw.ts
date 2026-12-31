import { TRPCError } from '@trpc/server';
import { run } from './run';

export async function runFfmpegOrThrow(args: string[], what: string): Promise<void> {
  const result = await run(args, 30 * 60_000);
  if (result.code !== 0)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `${what} failed (encrypted or damaged disc?): ${result.stderr.slice(0, 300)}`,
    });
}
