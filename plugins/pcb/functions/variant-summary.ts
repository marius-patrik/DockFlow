import { applyVariant } from './apply-variant';
import { dnpReferences } from './dnp-references';
import type { Schematic } from './schematic';
import type { AssemblyVariant, VariantSummary } from './schematic-fields';
import { variantUnknownReferences } from './variant-unknown-references';

export function variantSummary(schematic: Schematic, variant: AssemblyVariant): VariantSummary {
  const effective = applyVariant(schematic, variant);
  const changedValues: VariantSummary['changedValues'] = [];
  for (const symbol of effective.symbols) {
    const base = schematic.symbols.find((candidate) => candidate.uuid === symbol.uuid);
    if (base && base.value !== symbol.value) {
      changedValues.push({ reference: symbol.reference, from: base.value, to: symbol.value });
    }
  }
  const dnp = dnpReferences(effective);
  return {
    name: variant.name,
    populated: effective.symbols.filter(
      (symbol) => !symbol.reference.startsWith('#') && !symbol.dnp && symbol.inBom !== false,
    ).length,
    dnp,
    changedValues,
    unknownReferences: variantUnknownReferences(schematic, variant),
  };
}
