import { ACTIVITY_CAP, type ActivityEvent } from './collaboration';

export function appendActivity(feed: ActivityEvent[], event: ActivityEvent): ActivityEvent[] {
  return [...feed, event].slice(-ACTIVITY_CAP);
}
