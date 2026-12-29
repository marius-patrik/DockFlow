import { TRPCError } from '@trpc/server';

export function fsError(error: unknown, rel: string): TRPCError {
  if (error instanceof TRPCError) return error;
  const code = (error as NodeJS.ErrnoException)?.code;
  switch (code) {
    case 'ENOENT':
      return new TRPCError({ code: 'NOT_FOUND', message: `Not found: ${rel || '.'}` });
    case 'EEXIST':
      return new TRPCError({ code: 'CONFLICT', message: `Already exists: ${rel}` });
    case 'EISDIR':
      return new TRPCError({ code: 'BAD_REQUEST', message: `Is a directory: ${rel}` });
    case 'ENOTDIR':
      return new TRPCError({ code: 'BAD_REQUEST', message: `Not a directory: ${rel}` });
    case 'EACCES':
    case 'EPERM':
      return new TRPCError({ code: 'FORBIDDEN', message: `Permission denied: ${rel}` });
    default:
      return new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: error instanceof Error ? error.message : `Filesystem error on ${rel}`,
      });
  }
}
