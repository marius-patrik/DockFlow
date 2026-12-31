import { describe, expect, test } from 'bun:test';
import {
  buildWalkthroughRegistry,
  evaluateWalkthrough,
  parseWalkthroughContributions,
  parseWhenClause,
  searchWalkthroughs,
  selectWalkthroughsToOpenOnInstall,
} from '../../../packages/client/src/lib/vscode-extension-walkthroughs';

const CONTRIBUTES = [
  {
    id: 'getStarted',
    title: 'Get Started with Acme',
    description: 'Learn the Acme workflow.',
    icon: 'media/icon.svg',
    steps: [
      {
        id: 'openFile',
        title: 'Open a file',
        description: 'Open any file to begin.',
        media: { image: 'media/open.png', altText: 'Opening a file' },
        completionEvents: ['onCommand:workbench.action.files.openFile'],
      },
      {
        id: 'installHelper',
        title: 'Install the helper',
        description: 'The helper extension powers Acme.',
        media: { markdown: 'media/helper.md' },
        completionEvents: ['extensionInstalled:acme.helper', 'onContext:acme.ready'],
      },
      {
        id: 'advanced',
        title: 'Advanced tuning',
        description: 'Only for advanced users.',
        completionEvents: ['onSettingChanged:acme.level'],
        when: "acme.mode == 'advanced'",
      },
    ],
  },
  {
    id: 'whatsNew',
    title: "What's New",
    description: 'New in this release.',
    when: '!acme.dismissedWhatsNew',
    steps: [{ id: 'read', title: 'Read the notes', description: 'Release notes.' }],
  },
];

describe('extension walkthrough contributions (PLAN 49)', () => {
  test('parses valid contributions into qualified walkthroughs', () => {
    const { walkthroughs, issues } = parseWalkthroughContributions('acme.tools', CONTRIBUTES);
    expect(issues).toEqual([]);
    expect(walkthroughs.map((walkthrough) => walkthrough.qualifiedId)).toEqual([
      'acme.tools#getStarted',
      'acme.tools#whatsNew',
    ]);
    expect(walkthroughs[0]?.steps[0]?.media).toEqual({
      kind: 'image',
      path: 'media/open.png',
      altText: 'Opening a file',
    });
    expect(walkthroughs[0]?.steps[1]?.media?.kind).toBe('markdown');
    expect(parseWalkthroughContributions('acme.tools', undefined)).toEqual({
      walkthroughs: [],
      issues: [],
    });
  });

  test('invalid entries are excluded and named, valid siblings register', () => {
    const { walkthroughs, issues } = parseWalkthroughContributions('acme.tools', [
      { title: 'No id', description: 'x', steps: [{ id: 's', title: 'S', description: 'd' }] },
      { id: 'noTitle', description: 'x', steps: [{ id: 's', title: 'S', description: 'd' }] },
      { id: 'noSteps', title: 'T', description: 'x', steps: [] },
      {
        id: 'mixed',
        title: 'Mixed',
        description: 'x',
        steps: [
          { id: 'ok', title: 'OK', description: 'd' },
          { id: 'ok', title: 'Dupe', description: 'd' },
          {
            id: 'escape',
            title: 'Escape',
            description: 'd',
            media: { image: '../secret.png', altText: 'x' },
          },
          { id: 'noAlt', title: 'No alt', description: 'd', media: { svg: 'media/a.svg' } },
          {
            id: 'both',
            title: 'Both',
            description: 'd',
            media: { image: 'a.png', svg: 'a.svg', altText: 'x' },
          },
          {
            id: 'badEvent',
            title: 'Bad event',
            description: 'd',
            completionEvents: ['onMagic:zap', 'onView:acme.view'],
          },
          { id: 'badWhen', title: 'Bad when', description: 'd', when: 'acme.mode ===' },
        ],
      },
      {
        id: 'mixed',
        title: 'Duplicate walkthrough',
        description: 'x',
        steps: [{ id: 's', title: 'S', description: 'd' }],
      },
    ]);
    expect(walkthroughs.map((walkthrough) => walkthrough.id)).toEqual(['mixed']);
    expect(walkthroughs[0]?.steps.map((step) => step.id)).toEqual([
      'ok',
      'escape',
      'noAlt',
      'both',
      'badEvent',
      'badWhen',
    ]);
    expect(walkthroughs[0]?.steps[1]?.media).toBeUndefined();
    expect(walkthroughs[0]?.steps[4]?.completionEvents).toEqual(['onView:acme.view']);
    expect(issues.map((issue) => issue.code)).toEqual([
      'missing-id',
      'missing-title',
      'missing-steps',
      'duplicate-step-id',
      'media-path-escapes-extension',
      'missing-media-alt-text',
      'invalid-media',
      'unknown-completion-event',
      'invalid-when-clause',
      'duplicate-walkthrough-id',
    ]);
    expect(parseWalkthroughContributions('acme.tools', 'nope').issues[0]?.code).toBe(
      'not-an-array',
    );
  });

  test('registry merges extensions, first qualified id wins', () => {
    const registry = buildWalkthroughRegistry([
      { extensionId: 'acme.tools', contributes: CONTRIBUTES },
      { extensionId: 'acme.tools', contributes: CONTRIBUTES },
      {
        extensionId: 'other.ext',
        contributes: [
          {
            id: 'intro',
            title: 'Intro',
            description: 'd',
            steps: [{ id: 's', title: 'S', description: 'd' }],
          },
        ],
      },
    ]);
    expect(registry.walkthroughs.map((walkthrough) => walkthrough.qualifiedId)).toEqual([
      'acme.tools#getStarted',
      'acme.tools#whatsNew',
      'other.ext#intro',
    ]);
    expect(registry.byQualifiedId.get('other.ext#intro')?.title).toBe('Intro');
    expect(registry.issues.map((issue) => issue.code)).toEqual([
      'duplicate-walkthrough-id',
      'duplicate-walkthrough-id',
    ]);
  });

  test('progress counts explicit, event, installed and context completion; hidden steps excluded', () => {
    const registry = buildWalkthroughRegistry([
      { extensionId: 'acme.tools', contributes: CONTRIBUTES },
    ]);
    const walkthrough = registry.byQualifiedId.get('acme.tools#getStarted');
    if (walkthrough === undefined) throw new Error('walkthrough missing');

    const fresh = evaluateWalkthrough(walkthrough);
    expect(fresh.steps.map((step) => step.status)).toEqual(['incomplete', 'incomplete', 'hidden']);
    expect(fresh).toMatchObject({
      completed: 0,
      total: 2,
      percent: 0,
      nextStepId: 'openFile',
      isComplete: false,
    });

    const progressed = evaluateWalkthrough(walkthrough, {
      firedEvents: ['onCommand:workbench.action.files.openFile'],
      installedExtensionIds: ['acme.helper'],
      context: { 'acme.mode': 'advanced' },
    });
    expect(progressed.steps.map((step) => step.status)).toEqual([
      'complete',
      'complete',
      'incomplete',
    ]);
    expect(progressed).toMatchObject({
      completed: 2,
      total: 3,
      percent: 67,
      nextStepId: 'advanced',
    });

    const done = evaluateWalkthrough(walkthrough, {
      completedStepIds: { 'acme.tools#getStarted': ['openFile', 'advanced'] },
      context: { 'acme.ready': true, 'acme.mode': 'advanced' },
    });
    expect(done).toMatchObject({ completed: 3, total: 3, percent: 100, isComplete: true });
    expect(done.nextStepId).toBeUndefined();
  });

  test('walkthrough when clause hides the whole walkthrough', () => {
    const registry = buildWalkthroughRegistry([
      { extensionId: 'acme.tools', contributes: CONTRIBUTES },
    ]);
    const whatsNew = registry.byQualifiedId.get('acme.tools#whatsNew');
    if (whatsNew === undefined) throw new Error('walkthrough missing');
    expect(evaluateWalkthrough(whatsNew).visible).toBe(true);
    const hidden = evaluateWalkthrough(whatsNew, { context: { 'acme.dismissedWhatsNew': true } });
    expect(hidden.visible).toBe(false);
    expect(hidden.steps).toEqual([{ stepId: 'read', status: 'hidden' }]);
    expect(hidden.isComplete).toBe(false);
  });

  test('when clauses: keys, negation, equality, and/or, parentheses, refusal', () => {
    expect(parseWhenClause('a && (b || !c)')).toBeDefined();
    expect(parseWhenClause("mode != 'basic'")).toBeDefined();
    expect(parseWhenClause('a &&')).toBeUndefined();
    expect(parseWhenClause('a === b')).toBeUndefined();
    expect(parseWhenClause('')).toBeUndefined();
    expect(parseWhenClause('!(a)')).toBeUndefined();
  });

  test('open-on-install honours the setting, seen list and when clause', () => {
    const registry = buildWalkthroughRegistry([
      { extensionId: 'acme.tools', contributes: CONTRIBUTES },
    ]);
    expect(
      selectWalkthroughsToOpenOnInstall(registry, {
        extensionId: 'acme.tools',
        openOnInstall: true,
      }),
    ).toEqual(['acme.tools#getStarted', 'acme.tools#whatsNew']);
    expect(
      selectWalkthroughsToOpenOnInstall(registry, {
        extensionId: 'acme.tools',
        openOnInstall: false,
      }),
    ).toEqual([]);
    expect(
      selectWalkthroughsToOpenOnInstall(registry, {
        extensionId: 'acme.tools',
        openOnInstall: true,
        seenQualifiedIds: ['acme.tools#getStarted'],
        context: { 'acme.dismissedWhatsNew': true },
      }),
    ).toEqual([]);
    expect(
      selectWalkthroughsToOpenOnInstall(registry, {
        extensionId: 'other.ext',
        openOnInstall: true,
      }),
    ).toEqual([]);
  });

  test('search matches tokens across title, description and steps, title first', () => {
    const registry = buildWalkthroughRegistry([
      { extensionId: 'acme.tools', contributes: CONTRIBUTES },
      {
        extensionId: 'other.ext',
        contributes: [
          {
            id: 'acmeImport',
            title: 'Import from Acme',
            description: 'Bring Acme data over.',
            steps: [{ id: 's', title: 'Pick a file', description: 'd' }],
          },
        ],
      },
    ]);
    expect(
      searchWalkthroughs(registry, 'acme').map((walkthrough) => walkthrough.qualifiedId),
    ).toEqual(['acme.tools#getStarted', 'other.ext#acmeImport', 'acme.tools#whatsNew']);
    expect(searchWalkthroughs(registry, 'helper').map((walkthrough) => walkthrough.id)).toEqual([
      'getStarted',
    ]);
    expect(searchWalkthroughs(registry, '').map((walkthrough) => walkthrough.id)).toEqual([
      'getStarted',
      'whatsNew',
      'acmeImport',
    ]);
    expect(
      searchWalkthroughs(registry, '', { 'acme.dismissedWhatsNew': true }).map(
        (walkthrough) => walkthrough.id,
      ),
    ).toEqual(['getStarted', 'acmeImport']);
  });
});
