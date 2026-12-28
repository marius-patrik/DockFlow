import { describe, expect, test } from 'bun:test';
import { PANEL_TUTORIALS } from '../../src/lib/help/panel-tutorials';
import { parseTutorialProgress } from '../../src/lib/help/parse-tutorial-progress';
import { toggleTutorialStep } from '../../src/lib/help/toggle-tutorial-step';
import { tutorialProgress } from '../../src/lib/help/tutorial-progress';

describe('panel tutorials', () => {
  test('every contextual surface gets a tutorial with steps', () => {
    expect(PANEL_TUTORIALS.map((tutorial) => tutorial.panelId)).toEqual([
      'keychain',
      'data',
      'flow',
      'settings',
      'appearance',
      'files',
      'git',
      'github',
      'agent',
      'browser',
      'terminal',
      'document',
      'sheet',
    ]);
    for (const tutorial of PANEL_TUTORIALS) {
      expect(tutorial.stepIds).toEqual(['point1', 'point2', 'point3']);
    }
  });

  test('toggling steps tracks progress to completion and back', () => {
    const tutorial = PANEL_TUTORIALS[0];
    if (!tutorial) throw new Error('tutorial missing');
    let progress = toggleTutorialStep({}, 'keychain', 'point2');
    expect(tutorialProgress(tutorial, progress)).toEqual({
      done: 1,
      total: 3,
      complete: false,
      nextStepId: 'point1',
    });
    progress = toggleTutorialStep(progress, 'keychain', 'point1');
    progress = toggleTutorialStep(progress, 'keychain', 'point3');
    expect(tutorialProgress(tutorial, progress).complete).toBe(true);
    progress = toggleTutorialStep(progress, 'keychain', 'point3');
    expect(progress.keychain).toEqual(['point1', 'point2']);
  });

  test('stored progress parses to known panels and steps in order', () => {
    expect(
      parseTutorialProgress(
        JSON.stringify({ keychain: ['point3', 'point1', 'nope'], ghost: ['point1'] }),
      ),
    ).toEqual({ keychain: ['point1', 'point3'] });
    expect(parseTutorialProgress('not json')).toEqual({});
    expect(parseTutorialProgress(null)).toEqual({});
  });
});
