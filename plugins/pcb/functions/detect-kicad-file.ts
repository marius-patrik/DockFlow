import { headOf } from './head-of';
import { parseSexpr } from './parse-sexpr';
import {
  KIND_BY_EXTENSION,
  KIND_BY_ROOT,
  type KicadFileInfo,
  type KicadFileKind,
  VERSION_MAJORS,
} from './round-trip';
import { scalarAt } from './scalar-at';

export function detectKicadFile(name: string, text: string): KicadFileInfo {
  const lower = name.toLowerCase();
  const extension = Object.keys(KIND_BY_EXTENSION).find((ext) => lower.endsWith(ext));
  let kind: KicadFileKind = (extension ? KIND_BY_EXTENSION[extension] : undefined) ?? 'unknown';
  let root: string | null = null;
  let version: number | null = null;
  let generator: string | null = null;
  let generatorVersion: string | null = null;
  const trimmed = text.trimStart();
  if (trimmed.startsWith('{')) {
    kind = kind === 'unknown' ? 'project' : kind;
    try {
      const parsed = JSON.parse(text) as { meta?: { version?: unknown | undefined } };
      if (typeof parsed.meta?.version === 'number') version = parsed.meta.version;
    } catch {
      /* reported by round-trip */
    }
  } else if (trimmed.startsWith('(')) {
    try {
      const node = parseSexpr(text);
      root = headOf(node);
      if (kind === 'unknown' && root) kind = KIND_BY_ROOT[root] ?? 'unknown';
      for (const child of node.items.slice(1)) {
        const head = headOf(child);
        if (child.kind !== 'list' || !head) continue;
        if (head === 'version') version = Number(scalarAt(child, 1)) || null;
        if (head === 'generator') generator = scalarAt(child, 1);
        if (head === 'generator_version') generatorVersion = scalarAt(child, 1);
      }
      // .kicad_dru has no root wrapper KiCad recognises by name alone.
      if (kind === 'unknown' && root === 'version') kind = 'design-rules';
    } catch {
      /* reported by round-trip */
    }
  }
  const major =
    version === null ? null : (VERSION_MAJORS.find(([stamp]) => version >= stamp)?.[1] ?? null);
  return { kind, root, version, generator, generatorVersion, kicadMajor: major };
}
