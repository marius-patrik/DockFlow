import { cloneAppearance } from './clone-appearance';
import { type Appearance, defaultAppearance, type VectorDocument } from './model';

export function documentDefaultAppearance(doc: VectorDocument): Appearance {
  return doc.defaultAppearance ? cloneAppearance(doc.defaultAppearance) : defaultAppearance();
}
