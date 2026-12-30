import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { PANEL_TUTORIALS, type TutorialProgress } from './panel-tutorials';

/** Parse stored progress, keeping only known panels and steps. */
export function parseTutorialProgress(raw: string | null): TutorialProgress {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const progress: TutorialProgress = {};
    for (const tutorial of PANEL_TUTORIALS) {
      const stored = (parsed as Record<string, unknown>)[tutorial.panelId];
      if (!Array.isArray(stored)) continue;
      const done = new Set(stored.filter((id): id is string => typeof id === 'string'));
      progress[tutorial.panelId] = tutorial.stepIds.filter((id) => done.has(id));
    }
    return progress;
  } catch (error) {
    ignoreCaughtError(
      'parse tutorial progress',
      error,
      'junk storage reads as no tutorial progress',
    );
    return {};
  }
}
