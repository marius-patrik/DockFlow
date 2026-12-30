import { BUILTIN_SPICE_MODELS, type SimModelEntry } from './spice-types';

export function searchSpiceModels(query: string): SimModelEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return BUILTIN_SPICE_MODELS;
  return BUILTIN_SPICE_MODELS.filter((model) =>
    `${model.name} ${model.kind} ${model.description}`.toLowerCase().includes(needle),
  );
}
