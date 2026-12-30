import { A11Y_LANGUAGES, A11Y_RULES, type AltTextKind } from './accessibility-model';
import { normalizeA11yMetadata } from './normalize-a11y-metadata';
import { normalizeA11ySettings } from './normalize-a11y-settings';

export function accessibilityCatalogue() {
  return {
    rules: A11Y_RULES,
    languages: A11Y_LANGUAGES,
    altTextKinds: [
      'picture',
      'shape',
      'textbox',
      'chart',
      'smartart',
      'drawing',
      'table',
      'equation',
      'video',
      'audio',
      'model3d',
    ] as AltTextKind[],
    defaults: {
      metadata: normalizeA11yMetadata(null),
      settings: normalizeA11ySettings(null),
    },
  };
}
