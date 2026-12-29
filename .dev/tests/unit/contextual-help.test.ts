import { describe, expect, test } from 'bun:test';
import {
  CONTEXTUAL_HELP_TOPICS,
  contextualHelpTopic,
} from '../../../packages/client/src/lib/help/contextual-help';
import { PANEL_IDS } from '../../../packages/client/src/lib/layout/panel-ids';

describe('contextual help topics', () => {
  test('every registered panel resolves to a topic', () => {
    for (const panelId of PANEL_IDS) {
      expect(contextualHelpTopic(panelId)?.panelId ?? '').toBe(panelId);
    }
  });

  test('topic-less and per-instance panels resolve to null', () => {
    expect(contextualHelpTopic('editor:packages/client/src/App.tsx')).toBeNull();
    expect(contextualHelpTopic('browser:abc')).toBeNull();
    expect(contextualHelpTopic('document:notes.md')).toBeNull();
    expect(contextualHelpTopic(null)).toBeNull();
    expect(contextualHelpTopic(undefined)).toBeNull();
    expect(contextualHelpTopic('')).toBeNull();
  });

  test('topic ids are unique with a positive point count', () => {
    const ids = CONTEXTUAL_HELP_TOPICS.map((topic) => topic.panelId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const topic of CONTEXTUAL_HELP_TOPICS) {
      expect(topic.pointCount).toBeGreaterThan(0);
    }
  });
});
