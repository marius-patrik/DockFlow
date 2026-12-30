import type { Checkout } from './collaboration';

/** Exclusive edit: while checked out, only the holder may edit. */
export function canEditDocument(checkout: Checkout | null, authorId: string): boolean {
  return checkout === null || checkout.authorId === authorId;
}
