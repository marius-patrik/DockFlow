import { CONTEXTUAL_HELP_TOPICS } from '@/lib/help/contextual-help';
import { WHATS_NEW } from '@/lib/help/whats-new';
import type { HelpSearchEntry } from './help-search-entry';
import { PRD_HELP_CORPUS } from './prd-help-corpus';

/**
 * Assemble the offline help-search index (UX phase 21, §16) from the
 * content the app already ships: Help sections, contextual topics,
 * guided-tour steps, what's-new entries and the shortcuts cheat
 * sheet. `translate` is injected so the index is built in the active
 * locale (and tests use a fixture); English keyword synonyms ride
 * along in every locale so "bug" finds Report a problem anywhere.
 */
export function buildHelpSearchIndex(translate: (key: string) => string): HelpSearchEntry[] {
  const sections: {
    id: HelpSearchEntry['section'];
    keywords: string;
  }[] = [
    { id: 'context', keywords: 'this panel explain surface help for' },
    { id: 'tour', keywords: 'guided tour walkthrough getting started onboarding' },
    { id: 'setup', keywords: 'setup checklist configure connect account first run' },
    { id: 'whats-new', keywords: 'whats new changelog release updates version' },
    { id: 'about', keywords: 'about version build app info' },
    { id: 'report', keywords: 'report problem bug issue diagnostics support broken' },
    { id: 'docs', keywords: 'docs documentation prd product requirements manual guide' },
  ];
  const entries: HelpSearchEntry[] = sections.map(({ id, keywords }) => ({
    id: `help-section-${id}`,
    title: translate(`help.section.${id}`),
    body: id === 'report' ? translate('help.reportBody') : translate('help.subtitle'),
    keywords,
    section: id,
  }));

  for (const topic of CONTEXTUAL_HELP_TOPICS) {
    const base = `help.context.${topic.panelId}`;
    const points = Array.from({ length: topic.pointCount }, (_, index) =>
      translate(`${base}.point${index + 1}`),
    );
    entries.push({
      id: `help-topic-${topic.panelId}`,
      title: translate(`${base}.title`),
      body: [translate(`${base}.summary`), ...points].join(' '),
      keywords: topic.panelId,
      section: 'context',
      panelId: topic.panelId,
    });
  }

  const tourSteps = ['Palette', 'Context', 'Profiles', 'Hosts'] as const;
  for (const step of tourSteps) {
    entries.push({
      id: `help-tour-${step.toLowerCase()}`,
      title: translate(`help.tour${step}Title`),
      body: translate(`help.tour${step}Body`),
      keywords: 'tour',
      section: 'tour',
    });
  }

  WHATS_NEW.forEach((entry, index) => {
    entries.push({
      id: `help-whats-new-${index}`,
      title: entry.title,
      body: entry.surface,
      keywords: 'whats new changelog',
      section: 'whats-new',
    });
  });

  PRD_HELP_CORPUS.forEach((entry, index) => {
    entries.push({
      id: `help-docs-${index}`,
      title: entry.title,
      body: entry.body,
      keywords: 'docs documentation prd',
      section: 'docs',
    });
  });

  entries.push({
    id: 'help-shortcuts',
    title: translate('keyboardShortcuts'),
    body: translate('keyboardShortcutsHint'),
    keywords: 'keyboard shortcuts hotkeys keybindings cheat sheet',
    section: 'shortcuts',
  });

  return entries;
}
