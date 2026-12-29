/**
 * Advanced surfaces that introduce themselves on first open
 * (UX phase 15, §1 progressive disclosure). Copy lives in i18n under
 * `surfaceIntro.<id>.{title,purpose,safety}`; adding a surface is one
 * id here, its strings, and one `<SurfaceIntro>` at the surface.
 */
export const SURFACE_INTRO_IDS = ['shell-layout', 'theme-stack', 'context-menu'] as const;

export type SurfaceIntroId = (typeof SURFACE_INTRO_IDS)[number];

/** localStorage key holding the JSON array of dismissed intro ids. */
export const SURFACE_INTRO_STORAGE_KEY = 'dockflow-surface-intros-v1';
