import { cadDesigns } from '@dockflow/client/db/schema';
import { cadVersionRowName } from '@dockflow/client/lib/cad/cad-version-row-name';
import { evaluateAssembly } from '@dockflow/client/lib/cad/evaluate-assembly';
import { normalizeCadVersioning } from '@dockflow/client/lib/cad/normalize-cad-versioning';
import type { CadDesign } from '@dockflow/client/lib/cad-types';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { requireDb } from './procedure';

/**
 * Assembly expansion (parity §8): evaluate hierarchy + joints, resolve
 * external/derived definitions from the account's saved designs (so
 * source edits propagate), and build the kernel instance list. The
 * root feature program joins as a grounded body when it has solids.
 */
export async function assemblyRequest(
  userId: string,
  document: CadDesign,
  prepareDesign: (document: CadDesign) => CadDesign,
) {
  const prepared = prepareDesign(document);
  const evaluation = evaluateAssembly(prepared);
  const definitions = new Map(
    (prepared.componentDefinitions ?? []).map((definition) => [definition.id, definition]),
  );
  const resolvedFeatures = new Map<string, CadDesign['features']>();
  for (const definition of definitions.values()) {
    if (definition.externalDesignId !== undefined) {
      const db = requireDb();
      // A pinned reference (parity §1) resolves from its version
      // snapshot; unpinned references follow the live design.
      const pin = normalizeCadVersioning(prepared.versioning).referencePins[definition.id];
      const [row] =
        pin && pin.designId === definition.externalDesignId
          ? await db
              .select()
              .from(cadDesigns)
              .where(
                and(
                  eq(cadDesigns.name, cadVersionRowName(pin.designId, pin.version)),
                  eq(cadDesigns.userId, userId),
                ),
              )
              .limit(1)
          : await db
              .select()
              .from(cadDesigns)
              .where(
                and(eq(cadDesigns.id, definition.externalDesignId), eq(cadDesigns.userId, userId)),
              )
              .limit(1);
      if (!row)
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: pin
            ? `Pinned version ${pin.version} of external component design ${definition.externalDesignId} not found`
            : `External component design ${definition.externalDesignId} not found`,
        });
      const source = prepareDesign(row.document as CadDesign);
      resolvedFeatures.set(
        definition.id,
        definition.deriveFeatureIds
          ? source.features.filter((feature) => definition.deriveFeatureIds?.includes(feature.id))
          : source.features,
      );
    } else {
      resolvedFeatures.set(definition.id, definition.features ?? []);
    }
  }
  const instances = evaluation.instances.map((entry) => ({
    instanceId: entry.instance.id,
    name: entry.instance.name,
    definitionId: entry.instance.definitionId,
    features: resolvedFeatures.get(entry.instance.definitionId) ?? [],
    matrix: entry.matrix,
    phantom: entry.instance.phantom ?? false,
    sheetMetalRule: prepared.sheetMetalRule,
  }));
  const rootHasSolid = prepared.features.some((feature) => feature.kind !== 'sketch');
  if (rootHasSolid) {
    instances.unshift({
      instanceId: '__root__',
      name: 'Root body',
      definitionId: '__root__',
      features: prepared.features,
      matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      phantom: false,
      sheetMetalRule: prepared.sheetMetalRule,
    });
  }
  return { prepared, evaluation, instances };
}

export const hasAssembly = (document: CadDesign) => (document.components?.length ?? 0) > 0;
