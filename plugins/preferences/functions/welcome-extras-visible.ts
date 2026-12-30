import { resolveWalkthroughsOpenOnInstall } from './resolve-walkthroughs-open-on-install';

/** First-run welcome extras (picker + checklist) show only while on. */
export function welcomeExtrasVisible(value: unknown, returning: boolean): boolean {
  return !returning && resolveWalkthroughsOpenOnInstall(value);
}
