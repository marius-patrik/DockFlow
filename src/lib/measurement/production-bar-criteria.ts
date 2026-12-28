export interface ProductionBarCriterion {
  name: string;
  /** Checklist section titles (prefix match) that must be fully checked. */
  sections: string[];
}

/**
 * The production-grade bar (UX-IMPROVEMENTS "Definition of production
 * grade") as data: each criterion is met exactly when every checklist
 * section it accepts on is fully checked. TODO row 35.
 */
export const PRODUCTION_BAR_CRITERIA: ProductionBarCriterion[] = [
  { name: 'First success within 60 seconds, guided', sections: ['1. First run'] },
  { name: 'Every surface has designed states', sections: ['3. States'] },
  {
    name: 'No silent data loss; destructive actions undoable/confirmed',
    sections: ['12. Data-loss'],
  },
  { name: 'Full keyboard + screen-reader names; WCAG 2.2 AA', sections: ['8. Focus', '7. Colour'] },
  { name: 'Interaction latency budgets hold', sections: ['10. Performance'] },
  { name: 'One voice in EN/CS/SK', sections: ['4. Microcopy', '19. i18n'] },
  { name: 'App explains itself in-app', sections: ['16. Help'] },
  {
    name: 'Delight present, never at latency/clarity cost',
    sections: ['14. Delight', '9. Motion'],
  },
];
