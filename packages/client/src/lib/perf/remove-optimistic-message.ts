/**
 * Optimistic send rollback (UX checklist §10): a message echoed
 * locally before the server accepts it is removed by its local id
 * when the send fails, so the transcript never shows a message the
 * server refused. Messages appended after the echo (a reply, a
 * newer send) stay exactly where they are; an unknown id returns
 * the list unchanged.
 */
export function removeOptimisticMessage<T extends { id: number | string }>(
  messages: readonly T[],
  optimisticId: number | string,
): T[] {
  if (!messages.some((message) => message.id === optimisticId)) return [...messages];
  return messages.filter((message) => message.id !== optimisticId);
}
