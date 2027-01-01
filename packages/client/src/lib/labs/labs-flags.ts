/**
 * Labs feature flags (UX checklist §22, TODO row 69): experimental
 * surfaces surfaced in Preferences → Labs with a per-feature toggle
 * and a feedback link. This registry is the source of truth; the
 * `labs` section in settings.yaml mirrors it field for field (sync
 * enforced by .dev/tests/unit/labs-flags.test.ts), and each flag's
 * setting key is what the surface itself reads — a flag with no
 * reader does not belong here.
 */
import type { SettingKey } from '@/lib/settings-defaults';

export interface LabsFlag {
  /** Stable flag id, also the feedback-issue title tag. */
  id: string;
  /** Boolean setting key the surface reads. */
  key: SettingKey;
  label: string;
  description: string;
  /** Value when the user has never touched the toggle. */
  defaultEnabled: boolean;
  /** Where feedback for this feature goes. */
  feedbackUrl: string;
}

const feedback = (id: string, label: string): string =>
  `https://github.com/marius-patrik/DockFlow/issues/new?title=${encodeURIComponent(`[Labs] ${label}`)}&labels=labs&body=${encodeURIComponent(`Labs feature: ${id}\n\nWhat happened:\n\nWhat I expected:\n`)}`;

export const LABS_FLAGS: readonly LabsFlag[] = [
  {
    id: 'palette-frecency',
    key: 'labs.paletteFrecency',
    label: 'Command palette frecency ranking',
    description:
      'Experimental: recent and frequent command-palette entries rank higher. Turn off for pure fuzzy-match ranking.',
    defaultEnabled: true,
    feedbackUrl: feedback('palette-frecency', 'Command palette frecency ranking'),
  },
  {
    id: 'inline-agent',
    key: 'inlineAgent.enabled',
    label: 'Inline agent',
    description:
      'Experimental: enable inline agent in the editor. No inline agent surface exists yet; the resolved value is the contract it will read.',
    defaultEnabled: true,
    feedbackUrl: feedback('inline-agent', 'Inline agent'),
  },
  {
    id: 'simple-file-dialog',
    key: 'files.simpleDialog.enable',
    label: 'Simple file dialog',
    description:
      'Experimental: use the simple in-app file dialog instead of the native one. No simple dialog exists yet; the resolved value is the contract it will read.',
    defaultEnabled: false,
    feedbackUrl: feedback('simple-file-dialog', 'Simple file dialog'),
  },
];
