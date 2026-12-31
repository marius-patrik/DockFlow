/**
 * Contextual help topics (UX phase 10, §16): one anchored explanation
 * per complex surface, keyed by the panel id that owns it. Data only —
 * copy lives in i18n under `help.context.<panelId>.{title,summary,
 * point1..pointN}` (EN/CS/SK). Adding a surface is one row here plus
 * its strings; the toolbar `?` affordance and the Help centre section
 * pick it up with no component changes.
 */
import type { PanelId } from '@/lib/layout/panel-registry';

export interface ContextualHelpTopic {
  /** Panel id that owns the surface (exact match, never a prefix). */
  panelId: PanelId;
  /** Number of `pointN` strings the topic carries in i18n. */
  pointCount: number;
}

export const CONTEXTUAL_HELP_TOPICS: ContextualHelpTopic[] = [
  { panelId: 'keychain', pointCount: 3 },
  { panelId: 'data', pointCount: 3 },
  { panelId: 'flow', pointCount: 3 },
  { panelId: 'settings', pointCount: 3 },
  { panelId: 'appearance', pointCount: 3 },
  { panelId: 'files', pointCount: 3 },
  { panelId: 'git', pointCount: 3 },
  { panelId: 'github', pointCount: 3 },
  { panelId: 'agent', pointCount: 3 },
  { panelId: 'browser', pointCount: 3 },
  { panelId: 'terminal', pointCount: 3 },
  { panelId: 'document', pointCount: 3 },
  { panelId: 'code', pointCount: 3 },
  { panelId: 'sheet', pointCount: 3 },
  { panelId: 'image', pointCount: 3 },
  { panelId: 'slide', pointCount: 3 },
  { panelId: 'illustrator', pointCount: 3 },
  { panelId: 'problems', pointCount: 3 },
  { panelId: 'remote', pointCount: 3 },
  { panelId: 'blender', pointCount: 3 },
  { panelId: 'kicad', pointCount: 3 },
  { panelId: 'cad', pointCount: 3 },
  { panelId: 'music', pointCount: 3 },
  { panelId: 'video', pointCount: 3 },
  { panelId: 'layout', pointCount: 3 },
];

/**
 * The topic for a panel id, or null when the surface has none.
 * Per-instance ids (`editor:<path>`, `browser:<id>`) never match:
 * topics belong to whole surfaces, not to one open file or page.
 */
export function contextualHelpTopic(
  panelId: string | null | undefined,
): ContextualHelpTopic | null {
  if (!panelId) return null;
  return CONTEXTUAL_HELP_TOPICS.find((topic) => topic.panelId === panelId) ?? null;
}
