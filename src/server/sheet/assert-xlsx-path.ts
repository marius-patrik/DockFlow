import { TRPCError } from '@trpc/server';

export function assertXlsxPath(rel: string) {
  if (!/\.xlsx$/i.test(rel)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only .xlsx files are supported' });
  }
}
