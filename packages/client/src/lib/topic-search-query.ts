import { normaliseTopic } from './normalise-topic';

export function topicSearchQuery(topic: string): string {
  return `topic:${normaliseTopic(topic)}`;
}
