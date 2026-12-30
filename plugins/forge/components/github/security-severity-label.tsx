import { SEVERITY_KEYS } from './security-sections';

/** Localise a GitHub severity value; unknown values pass through raw. */
export function securitySeverityLabel(t: (key: string) => string, value: string): string {
  const key = SEVERITY_KEYS[value.toLowerCase()];
  return key ? t(key) : value;
}
