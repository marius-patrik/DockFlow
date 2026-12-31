import type { OutboxConsumer } from './outbox-relay';

export function consumersForTopic(
  consumers: readonly OutboxConsumer[],
  topic: string,
): OutboxConsumer[] {
  return consumers.filter((consumer) => consumer.topics === '*' || consumer.topics.includes(topic));
}
