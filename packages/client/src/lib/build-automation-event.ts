import type {
  MusicAutomationEvent,
  MusicAutomationEventType,
} from '@dockflow/plugin-music/functions/music-automation';

export function buildAutomationEvent(
  type: MusicAutomationEventType,
  data: Record<string, unknown>,
  id: string,
  now: Date = new Date(),
): MusicAutomationEvent {
  return { id, type, createdAt: now.toISOString(), data };
}
