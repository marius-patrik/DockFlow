import { FIELD_CATALOGUE } from '../fields-catalogue';
import { FIELD_CATEGORIES } from './field-types';

export function fieldCatalogue() {
  return { categories: FIELD_CATEGORIES, fields: FIELD_CATALOGUE };
}
