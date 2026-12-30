import { describe, expect, test } from 'bun:test';
import { firstSectionIdForSurface } from '@/lib/first-section-id-for-surface';
import { sectionBelongsToSurface } from '@/lib/section-belongs-to-surface';
import { SETTINGS_SCHEMA } from '@/lib/settings-schema';
import {
  APPEARANCE_SECTION_IDS,
  APPEARANCE_VIEW_IDS,
  PREFERENCES_VIEW_IDS,
} from '@/lib/settings-surface';
import { viewBelongsToSurface } from '@/lib/view-belongs-to-surface';

describe('Appearance / Preferences partition', () => {
  test('every settings section belongs to exactly one surface', () => {
    for (const section of SETTINGS_SCHEMA.sections) {
      expect(sectionBelongsToSurface(section.id, 'appearance')).toBe(
        !sectionBelongsToSurface(section.id, 'preferences'),
      );
    }
    const appearance = SETTINGS_SCHEMA.sections
      .filter((section) => sectionBelongsToSurface(section.id, 'appearance'))
      .map((section) => section.id);
    expect(appearance).toEqual([...APPEARANCE_SECTION_IDS]);
  });

  test('each surface opens on its namesake/first section', () => {
    // Schema order is general, layout, appearance: Appearance must not
    // open on Layout (density etc. would not be mounted).
    expect(firstSectionIdForSurface(SETTINGS_SCHEMA.sections, 'appearance')).toBe('appearance');
    expect(firstSectionIdForSurface(SETTINGS_SCHEMA.sections, 'preferences')).toBe('general');
  });

  test('appearance views and preferences views are disjoint', () => {
    for (const view of APPEARANCE_VIEW_IDS) {
      expect(viewBelongsToSurface(view, 'appearance')).toBe(true);
      expect(viewBelongsToSurface(view, 'preferences')).toBe(false);
    }
    for (const view of PREFERENCES_VIEW_IDS) {
      expect(viewBelongsToSurface(view, 'preferences')).toBe(true);
      expect(viewBelongsToSurface(view, 'appearance')).toBe(false);
    }
  });
});
