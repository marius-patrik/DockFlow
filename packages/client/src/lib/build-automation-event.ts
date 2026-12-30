import type { MusicAutomationEvent, MusicAutomationEventType } from './music-automation';

export function buildAutomationEvent(
  type: MusicAutomationEventType,
  data: Record<string, unknown>,
  id: string,
  now: Date = new Date(),
): MusicAutomationEvent {
  return { id, type, createdAt: now.toISOString(), data };
}
