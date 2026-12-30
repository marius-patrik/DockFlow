import type { OutboxConsumer } from './outbox-relay';

export function validateOutboxConsumers(
  consumers: readonly OutboxConsumer[],
): readonly OutboxConsumer[] {
  const names = new Set<string>();
  for (const consumer of consumers) {
    const name = consumer.name;
    if (!name.trim()) throw new Error('outbox relay: consumer name must not be empty');
    if (name !== name.trim()) {
      throw new Error(`outbox relay: consumer name ${JSON.stringify(name)} has surrounding space`);
    }
    if (names.has(name)) throw new Error(`outbox relay: duplicate consumer ${name}`);
    names.add(name);
    if (consumer.topics !== '*') {
      if (consumer.topics.length === 0) {
        throw new Error(`outbox relay: consumer ${name} subscribes to no topics`);
      }
      const topics = new Set<string>();
      for (const topic of consumer.topics) {
        if (!topic.trim()) throw new Error(`outbox relay: consumer ${name} has an empty topic`);
        if (topic !== topic.trim()) {
          throw new Error(
            `outbox relay: consumer ${name} topic ${JSON.stringify(topic)} has surrounding space`,
          );
        }
        if (topics.has(topic)) {
          throw new Error(`outbox relay: consumer ${name} subscribes to ${topic} twice`);
        }
        topics.add(topic);
      }
    }
  }
  return consumers;
}
