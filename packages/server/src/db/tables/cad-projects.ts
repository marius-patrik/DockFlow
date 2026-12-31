import { sql } from 'drizzle-orm';
import {
  check,
  doublePrecision,
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { appSchema } from '../namespaces';
import { nodes } from '../nodes-schema';
import { workspaces } from '../workspace-schema';
import { cadDesigns } from './cad-designs';

/**
 * CAD subtype (database.md §1, PLAN row 17): one row per CAD node,
 * keyed by `node_id` PK/FK `ON DELETE CASCADE`, carrying the metadata
 * extracted from the design document on save so library search and
 * filters read columns instead of unpacking `cad_designs.document`
 * JSONB per row. Geometry stays derived by the OCCT kernel and is
 * never stored; the bbox columns hold the last extracted extent when
 * the saved document carries one (all six or none, min <= max).
 * `cad_design_id` links the subtype to the document row that still
 * holds the feature program.
 */
export const CAD_PROJECT_UNITS = ['mm', 'cm', 'm', 'in', 'ft'] as const;
export type CadProjectUnits = (typeof CAD_PROJECT_UNITS)[number];

export const cadProjects = appSchema.table(
  'cad_projects',
  {
    nodeId: uuid('node_id')
      .primaryKey()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    cadDesignId: integer('cad_design_id')
      .notNull()
      .references(() => cadDesigns.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    units: text('units').notNull().default('mm'),
    sceneVersion: integer('scene_version').notNull().default(1),
    featureCount: integer('feature_count').notNull().default(0),
    project: text('project').notNull().default(''),
    folder: text('folder').notNull().default(''),
    bboxMinX: doublePrecision('bbox_min_x'),
    bboxMinY: doublePrecision('bbox_min_y'),
    bboxMinZ: doublePrecision('bbox_min_z'),
    bboxMaxX: doublePrecision('bbox_max_x'),
    bboxMaxY: doublePrecision('bbox_max_y'),
    bboxMaxZ: doublePrecision('bbox_max_z'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('cad_projects_cad_design_idx').on(table.cadDesignId),
    index('cad_projects_workspace_idx').on(table.workspaceId, table.project),
    index('cad_projects_workspace_units_idx').on(table.workspaceId, table.units),
    check('cad_projects_units', sql`${table.units} in ('mm', 'cm', 'm', 'in', 'ft')`),
    check('cad_projects_scene_version_positive', sql`${table.sceneVersion} >= 1`),
    check('cad_projects_feature_count_nonnegative', sql`${table.featureCount} >= 0`),
    check(
      'cad_projects_bbox_complete',
      sql`num_nonnulls(${table.bboxMinX}, ${table.bboxMinY}, ${table.bboxMinZ}, ${table.bboxMaxX}, ${table.bboxMaxY}, ${table.bboxMaxZ}) in (0, 6)`,
    ),
    check(
      'cad_projects_bbox_ordered',
      sql`${table.bboxMinX} is null or (${table.bboxMinX} <= ${table.bboxMaxX} and ${table.bboxMinY} <= ${table.bboxMaxY} and ${table.bboxMinZ} <= ${table.bboxMaxZ})`,
    ),
  ],
);

export type CadProject = typeof cadProjects.$inferSelect;
