import { cadProjects, nodes } from '@dockflow/client/db/schema';
import { eq } from 'drizzle-orm';
import { legacyNodeId } from './nodes-backfill';
import { ensurePersonalWorkspaceId } from './personal-workspace';
import type { requireDb } from './procedure';

/**
 * CAD subtype sync (database.md §1, PLAN row 17): every CAD save
 * extracts the searchable metadata from the design document into
 * `cad_projects` (units, scene version, feature count, project/folder,
 * bbox when the document carries one) keyed by the design's node id,
 * so library search reads columns instead of unpacking the document
 * JSONB. The node identity row is the writer's job
 * (`syncNodeIdentity`); this sync reads its workspace back so the
 * subtype lands in the node's tenant, falling back to the owner's
 * personal workspace for a node the stamp trigger has not resolved.
 */

type Db = ReturnType<typeof requireDb>;

export interface CadProjectMetadata {
  units: string;
  sceneVersion: number;
  featureCount: number;
  project: string;
  folder: string;
  bbox: { min: [number, number, number]; max: [number, number, number] } | null;
}

function finiteTriple(value: unknown): [number, number, number] | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const [x, y, z] = value as unknown[];
  if (![x, y, z].every((entry) => typeof entry === 'number' && Number.isFinite(entry))) {
    return null;
  }
  return [x as number, y as number, z as number];
}

/** Pure extraction: design document JSON -> subtype metadata columns. */
export function extractCadProjectMetadata(document: unknown): CadProjectMetadata {
  const design = (document ?? {}) as {
    units?: unknown;
    version?: unknown;
    features?: unknown;
    bbox?: { min?: unknown; max?: unknown };
    documentMeta?: { project?: unknown; folder?: unknown; settings?: { displayUnit?: unknown } };
  };
  const unitsRaw =
    typeof design.documentMeta?.settings?.displayUnit === 'string'
      ? design.documentMeta.settings.displayUnit
      : typeof design.units === 'string'
        ? design.units
        : 'mm';
  const units = ['mm', 'cm', 'm', 'in', 'ft'].includes(unitsRaw) ? unitsRaw : 'mm';
  const min = finiteTriple(design.bbox?.min);
  const max = finiteTriple(design.bbox?.max);
  const bbox =
    min && max && min[0] <= max[0] && min[1] <= max[1] && min[2] <= max[2] ? { min, max } : null;
  return {
    units,
    sceneVersion:
      typeof design.version === 'number' && Number.isInteger(design.version) && design.version >= 1
        ? design.version
        : 1,
    featureCount: Array.isArray(design.features) ? design.features.length : 0,
    project: typeof design.documentMeta?.project === 'string' ? design.documentMeta.project : '',
    folder: typeof design.documentMeta?.folder === 'string' ? design.documentMeta.folder : '',
    bbox,
  };
}

/**
 * Upsert the `cad_projects` row for a saved design. Returns the node
 * id the subtype keys on. Call after `syncNodeIdentity` so the node
 * row (and its workspace) exists.
 */
export async function syncCadProject(
  db: Db,
  input: { ownerId: string; cadDesignId: number; document: unknown },
): Promise<string> {
  const nodeId = legacyNodeId(input.ownerId, 'cad', input.cadDesignId);
  const [node] = await db
    .select({ workspaceId: nodes.workspaceId })
    .from(nodes)
    .where(eq(nodes.id, nodeId))
    .limit(1);
  const workspaceId = node?.workspaceId ?? (await ensurePersonalWorkspaceId(db, input.ownerId));
  const metadata = extractCadProjectMetadata(input.document);
  const values = {
    nodeId,
    cadDesignId: input.cadDesignId,
    workspaceId,
    units: metadata.units,
    sceneVersion: metadata.sceneVersion,
    featureCount: metadata.featureCount,
    project: metadata.project,
    folder: metadata.folder,
    bboxMinX: metadata.bbox?.min[0] ?? null,
    bboxMinY: metadata.bbox?.min[1] ?? null,
    bboxMinZ: metadata.bbox?.min[2] ?? null,
    bboxMaxX: metadata.bbox?.max[0] ?? null,
    bboxMaxY: metadata.bbox?.max[1] ?? null,
    bboxMaxZ: metadata.bbox?.max[2] ?? null,
    updatedAt: new Date(),
  };
  await db
    .insert(cadProjects)
    .values(values)
    .onConflictDoUpdate({ target: cadProjects.nodeId, set: values });
  return nodeId;
}
