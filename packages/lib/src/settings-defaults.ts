/**
 * Setting defaults (key -> default value), derived from settings.yaml
 * at build time by .dev/scripts/generate-settings-defaults.ts into
 * settings-defaults.generated.ts. The full schema
 * (labels/descriptions/options) lives in settings-schema.ts and loads
 * with Settings/palette/edit-panel only; the shell needs defaults
 * synchronously at startup (perf budget), so they ship as a literal.
 * Change a default in settings.yaml, never in the generated file.
 */
export * from './settings-defaults.generated';
