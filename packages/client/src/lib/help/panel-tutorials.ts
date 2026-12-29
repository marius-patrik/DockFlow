/**
 * Interactive per-panel tutorials (UX §16, TODO row 51): one
 * do-it-with-me tutorial per contextual-help surface, derived from
 * the topic registry so adding a surface adds its tutorial with no
 * component changes. Steps reuse the topic's `pointN` copy as the
 * thing to try in the live panel; completion is tracked per step.
 */

import type { PanelId } from '@/lib/layout/panel-registry';
import { CONTEXTUAL_HELP_TOPICS } from './contextual-help';

export interface PanelTutorial {
  panelId: PanelId;
  /** Step ids are `point1..pointN`, matching the topic's i18n keys. */
  stepIds: string[];
}

export const PANEL_TUTORIALS: PanelTutorial[] = CONTEXTUAL_HELP_TOPICS.map((topic) => ({
  panelId: topic.panelId,
  stepIds: Array.from({ length: topic.pointCount }, (_, index) => `point${index + 1}`),
}));

/** Completed step ids keyed by panel id. */
export type TutorialProgress = Record<string, string[]>;
