import type { ChecklistSection } from './parse-checklist-sections';
import { PRODUCTION_BAR_CRITERIA } from './production-bar-criteria';

export interface ProductionBarResult {
  name: string;
  met: boolean;
  /** Open boxes across the criterion's sections. */
  open: number;
  checked: number;
}

/** Evaluate every production-bar criterion against measured section counts. */
export function productionBarVerdict(sections: ChecklistSection[]): ProductionBarResult[] {
  return PRODUCTION_BAR_CRITERIA.map((criterion) => {
    const matched = criterion.sections.flatMap((prefix) =>
      sections.filter((section) => section.title.startsWith(prefix)),
    );
    const open = matched.reduce((sum, section) => sum + section.open, 0);
    const checked = matched.reduce((sum, section) => sum + section.checked, 0);
    return {
      name: criterion.name,
      met: matched.length === criterion.sections.length && open === 0 && checked > 0,
      open,
      checked,
    };
  });
}
