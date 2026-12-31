import type { ActivityEvent, ActivityKind } from './collaboration';

export function activityFor(feed: ActivityEvent[], kind?: ActivityKind): ActivityEvent[] {
  const list = kind ? feed.filter((e) => e.kind === kind) : feed;
  return [...list].sort((a, b) => b.at - a.at);
}
