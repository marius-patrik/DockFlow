import { TRPCError } from '@trpc/server';

export function assertPdfMagic(bytes: Uint8Array): void {
  // "%PDF-" — allow a small leading-junk window like pdf.js does.
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (!head.includes('%PDF-')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a PDF file' });
  }
}
