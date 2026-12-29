/**
 * LISTEN/NOTIFY wake-up payloads (database.md §22): ids/topics only,
 * always under Postgres' 8,000-byte NOTIFY limit. Anything larger
 * belongs in the outbox row the poke points at; the guard throws
 * before the notify so an oversized payload fails at the writer,
 * not silently at the listener.
 */
export const NOTIFY_PAYLOAD_MAX_BYTES = 8000;

export function notifyPayload(payload: string): string {
  const bytes = Buffer.byteLength(payload, 'utf8');
  if (bytes >= NOTIFY_PAYLOAD_MAX_BYTES) {
    throw new Error(
      `NOTIFY payload is ${bytes} bytes; wake-up pokes carry ids only (< ${NOTIFY_PAYLOAD_MAX_BYTES})`,
    );
  }
  return payload;
}
