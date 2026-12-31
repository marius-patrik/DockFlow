import { normaliseTopic } from '@dockflow/lib/normalise-topic';

export function topicSearchQuery(topic: string): string {
  return `topic:${normaliseTopic(topic)}`;
}
