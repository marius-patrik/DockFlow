import { describe, expect, test } from 'bun:test';
import { CONTEXTUAL_HELP_TOPICS, contextualHelpTopic } from '../../src/lib/help/contextual-help';

describe('contextual help topics', () => {
  test('the complex surfaces resolve to a topic', () => {
    for (const panelId of [
      'keychain',
      'data',
      'flow',
      'settings',
      'git',
      'terminal',
      'browser',
      'appearance',
      'files',
      'chat',
      'document',
      'sheet',
    ] as const) {
      expect(contextualHelpTopic(panelId)?.panelId ?? '').toBe(panelId);
    }
  });

  test('topic-less and per-instance panels resolve to null', () => {
    expect(contextualHelpTopic('github')).toBeNull();
    expect(contextualHelpTopic('music')).toBeNull();
    expect(contextualHelpTopic('editor:src/App.tsx')).toBeNull();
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
