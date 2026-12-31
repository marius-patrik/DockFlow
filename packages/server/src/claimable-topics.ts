import type { OutboxConsumer } from './outbox-relay';

/** Topics the relay may claim; null means every topic (a `*` consumer). */
export function claimableTopics(consumers: readonly OutboxConsumer[]): string[] | null {
  if (consumers.some((consumer) => consumer.topics === '*')) return null;
  return [...new Set(consumers.flatMap((consumer) => [...(consumer.topics as string[])]))];
}
