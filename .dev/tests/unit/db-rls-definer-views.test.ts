import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * database.md §15: views run `security_invoker=true` and SECURITY
 * DEFINER functions stay minimal, private-schema and audited. The
 * audit is this scanner over the canonical SQL sources
 * (`packages/server/src/db/*.ts`, which migrations and db:push both
 * apply): every definer function must live in `dockflow_private`
 * with a pinned `search_path`, and the exact definer inventory is
 * asserted so a new one lands only with a deliberate test update.
 * Schema sources must declare any view `security_invoker`.
 */
const root = path.join(import.meta.dir, '..', '..', '..');

function readDir(dir: string, filter: (name: string) => boolean): { file: string; src: string }[] {
  return readdirSync(dir)
    .filter(filter)
    .sort()
    .map((file) => ({ file, src: readFileSync(path.join(dir, file), 'utf8') }));
}

describe('RLS definer functions and views (§15)', () => {
  test('every SECURITY DEFINER function is private-schema with pinned search_path', () => {
    const sources = readDir(path.join(root, 'packages/server/src/db'), (name) =>
      name.endsWith('.ts'),
    );
    const definers: { file: string; name: string; pinned: boolean }[] = [];
    for (const { file, src } of sources) {
      for (const match of src.matchAll(
        /create or replace function\s+([a-z0-9_.]+)\s*\([\s\S]*?security definer\s*\n\s*set search_path\s*=\s*([^\n]+)/gi,
      )) {
        definers.push({ file, name: match[1] as string, pinned: true });
      }
      // Any definer the strict pattern missed (unpinned search_path or
      // different shape) still counts — and fails the inventory below.
      const rawCount = [...src.matchAll(/^\s*security definer\s*$/gim)].length;
      const matched = definers.filter((entry) => entry.file === file).length;
      expect(matched, `${file}: every SECURITY DEFINER pins search_path`).toBe(rawCount);
    }
    expect(definers.map((entry) => entry.name).sort()).toEqual([
      'dockflow_private.cad_link_role',
      'dockflow_private.cad_row_design_id',
      'dockflow_private.cad_row_owner',
      'dockflow_private.cad_row_workspace',
      'dockflow_private.cad_share_role',
      'dockflow_private.ensure_media_asset',
      'dockflow_private.has_workspace_role',
      'dockflow_private.propagate_workspace_id_to_children',
      'dockflow_private.stamp_workspace_id',
      'dockflow_private.stamp_workspace_id_from_parent',
      'dockflow_private.sync_media_asset',
    ]);
  });

  test('schema views declare security_invoker', () => {
    const schemaDirs = [
      path.join(root, 'packages/server/src/db'),
      path.join(root, 'packages/server/src/db/tables'),
    ];
    const views: string[] = [];
    for (const dir of schemaDirs) {
      for (const { file, src } of readDir(dir, (name) => name.endsWith('.ts'))) {
        for (const match of src.matchAll(/pgView\(\s*'([a-z0-9_]+)'([\s\S]*?)\)\.as\(/g)) {
          views.push(`${file}:${match[1]}`);
          expect(match[2], `${file} view ${match[1]}`).toContain('securityInvoker');
        }
        for (const match of src.matchAll(/create (?:or replace )?view\s+([a-z0-9_."]+)/gi)) {
          views.push(`${file}:${match[1]}`);
          expect(src, `${file} raw view ${match[1]}`).toContain('security_invoker');
        }
      }
    }
    // Inventory is asserted exactly: a new view updates this list in
    // the same change that proves its security_invoker declaration.
    expect(views).toEqual([]);
  });
});
