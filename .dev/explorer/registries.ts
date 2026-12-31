/**
 * Registry enumeration adapters for the exhaustive explorer
 * (issue #1735, unit 2/4).
 *
 * Every registry the explorer's action space is derived from is
 * enumerated here into one unified entry shape:
 * `{ kind, id, when?, source }`, where `source` is
 * `repo/relative/path#EXPORT` (or the profile YAML path) so every
 * entry can be traced back to its definition. `when` carries the
 * verbatim when-clause string where the source registry declares
 * one (debug commands, keybinding profile when-clauses); for
 * context-menu actions it carries the profile target name the
 * action is referenced under. Absent `when` means the source
 * declares no gate — not that reachability is proven.
 *
 * Enumeration is at runtime/import for panels, settings, command
 * arrays and file-type extension sets (the imported values are the
 * truth, not a copied list), from the profile YAML files on disk
 * for keybindings/context menus, and static (source-text) for tRPC
 * procedures (see `registries-trpc.ts`).
 *
 * This module deliberately does NOT build a canonical command
 * registry: formulation track A owns that. The command arrays that
 * exist today are enumerated as found, duplicate ids across arrays
 * are reported as gaps (`duplicateEntryGroups`), and
 * `registries-static.ts` fails when a new `*_COMMANDS` export
 * appears that is not registered in `KNOWN_COMMAND_EXPORTS` here.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DEBUG_COMMANDS } from '../../packages/client/src/lib/debug-commands';
import { REMOTE_COMMANDS as VIDEO_AND_MORE_REMOTE_COMMANDS } from '../../packages/client/src/lib/video-and-more';
import { REMOTE_COMMANDS as VIDEO_EXTENSIONS_REMOTE_COMMANDS } from '../../packages/client/src/lib/video-extensions';
import { VIDEO_EXTENSIONS } from '../../packages/client/src/lib/video-library';
import { SUBTITLE_EXTENSIONS } from '../../packages/client/src/lib/video-subtitles/part-01';
import { BINARY_DOCUMENT_EXTENSIONS } from '../../packages/lib/src/document';
import {
  DOCUMENT_FILE_EXTENSIONS,
  ILLUSTRATOR_EXTENSIONS,
  IMAGE_EXTENSIONS,
} from '../../packages/lib/src/file-types';
import { IMAGE_EXTENSIONS as GITHUB_IMAGE_EXTENSIONS } from '../../packages/lib/src/github-code';
import {
  AUDIO_FILE_EXTENSIONS,
  NATIVE_AUDIO_EXTENSIONS,
  TAG_WRITEBACK_EXTENSIONS,
} from '../../packages/lib/src/music-formats';
import { MUSIC_AUDIO_EXTENSIONS, MUSIC_COMMANDS } from '../../packages/lib/src/music-shell';
import { PANEL_IDS } from '../../packages/lib/src/panel-ids';
import { parseYaml } from '../../packages/lib/src/parse-yaml';
import { ALL_FIELDS, SETTINGS_SCHEMA } from '../../packages/lib/src/settings-schema';
import {
  BINARY_EXTENSIONS,
  DOCUMENT_EXTENSIONS as SERVER_DOCUMENT_EXTENSIONS,
} from '../../packages/server/src/document/shared-parts/part-01';
import { AUDIO_EXTENSIONS as SERVER_AUDIO_EXTENSIONS } from '../../packages/server/src/music/music-store-constants';
import { CAD_COMMANDS } from '../../plugins/cad/functions/customisation';
import { EDITOR_ACTION_COMMANDS } from '../../plugins/code/functions/editor-actions';
import { KNOWN_COMMANDS } from '../../plugins/document/functions/equations';
import {
  DEFAULT_QUICK_ACCESS_COMMANDS,
  QUICK_ACCESS_COMMANDS,
} from '../../plugins/document/functions/quick-access-toolbar';
import { MATH_COMMANDS } from '../../plugins/document/functions/symbols/part-02';
import { WIKI_EXTENSIONS } from '../../plugins/forge/functions/github-wiki';
import { KEYBOARD_COMMANDS } from '../../plugins/image/functions/image-access-formats/part-01';
import { ARTWORK_EXTENSIONS } from '../../plugins/music/functions/music-metadata-depth/artwork-candidate-names';
import { DANGEROUS_EXTENSIONS } from '../../plugins/music/functions/music-privacy';
import {
  PLAYLIST_EXTENSIONS,
  VIDEO_FILE_EXTENSIONS,
} from '../../plugins/music/functions/video-open';
import { PCB_COMMANDS } from '../../plugins/pcb/functions/customisation/part-02';
import { PROJECT_EXTENSIONS } from '../../plugins/pcb/functions/project-lifecycle';
import { CLI_COMMANDS } from '../../plugins/pcb/functions/scripting';
import { enumerateTrpcProcedures, type TrpcEnumeration } from './registries-trpc';

export type RegistryKind =
  | 'panel'
  | 'setting-section'
  | 'setting'
  | 'keybinding'
  | 'context-menu-target'
  | 'context-menu-action'
  | 'command'
  | 'file-extension'
  | 'trpc-procedure';

export interface UnifiedRegistryEntry {
  kind: RegistryKind;
  id: string;
  /** Verbatim when-clause (or context-menu target) when declared. */
  when?: string;
  /** `repo/relative/path#EXPORT` or profile YAML path. */
  source: string;
}

/**
 * Globally unique accounting key for one entry. Canonical ids are
 * NOT unique across registries today (two `REMOTE_COMMANDS` arrays,
 * quick-access defaults repeating quick-access commands, the same
 * extension in several sets); unit 1/4 accounting throws on
 * duplicate ids, so the explorer must key entries by this until
 * formulation track A lands a canonical command registry.
 */
export function uniqueEntryKey(entry: UnifiedRegistryEntry): string {
  // `when` is part of the key: one context-menu action referenced
  // under several targets is several explorer obligations.
  return `${entry.kind}:${entry.source}:${entry.id}:${entry.when ?? ''}`;
}

/** Repo root, derived from this file's location (`.dev/explorer/`). */
export function repoRoot(): string {
  return path.resolve(import.meta.dir, '../..');
}

/* ------------------------------------------------------------------ */
/* Panels + settings (runtime import)                                  */
/* ------------------------------------------------------------------ */

export function enumeratePanelEntries(): UnifiedRegistryEntry[] {
  return PANEL_IDS.map((id) => ({
    kind: 'panel' as const,
    id,
    source: 'packages/lib/src/panel-ids.ts#PANEL_IDS',
  }));
}

export function enumerateSettingEntries(): UnifiedRegistryEntry[] {
  const entries: UnifiedRegistryEntry[] = [];
  for (const section of SETTINGS_SCHEMA.sections) {
    entries.push({
      kind: 'setting-section',
      id: section.id,
      source: 'packages/lib/src/settings-schema.ts#SETTINGS_SCHEMA',
    });
  }
  for (const field of ALL_FIELDS) {
    entries.push({
      kind: 'setting',
      id: field.key,
      source: 'packages/lib/src/settings-schema.ts#ALL_FIELDS',
    });
  }
  return entries;
}

/* ------------------------------------------------------------------ */
/* Commands (runtime import of the arrays that exist today)            */
/* ------------------------------------------------------------------ */

/**
 * Every exported `*_COMMANDS` name in the repo, classified. The
 * static scan in `registries-static.ts` fails on any exported
 * `*_COMMANDS` not listed here, so a new command array cannot
 * silently stay outside the explorer's action space. Entries with
 * `enumerated: false` are numeric caps, not command arrays, and
 * carry the reason they contribute no entries.
 */
export interface KnownCommandExport {
  exportName: string;
  source: string;
  enumerated: boolean;
  note?: string;
}

export const KNOWN_COMMAND_EXPORTS: readonly KnownCommandExport[] = [
  {
    exportName: 'CAD_COMMANDS',
    source: 'plugins/cad/functions/customisation.ts',
    enumerated: true,
  },
  {
    exportName: 'DEBUG_COMMANDS',
    source: 'packages/client/src/lib/debug-commands.ts',
    enumerated: true,
  },
  {
    exportName: 'QUICK_ACCESS_COMMANDS',
    source: 'plugins/document/functions/quick-access-toolbar.ts',
    enumerated: true,
  },
  {
    exportName: 'DEFAULT_QUICK_ACCESS_COMMANDS',
    source: 'plugins/document/functions/quick-access-toolbar.ts',
    enumerated: true,
    note: 'subset of QUICK_ACCESS_COMMANDS; ids duplicate by design',
  },
  {
    exportName: 'MATH_COMMANDS',
    source: 'plugins/document/functions/symbols/part-02.ts',
    enumerated: true,
    note: 'record keyed by command name, not an array',
  },
  {
    exportName: 'EDITOR_ACTION_COMMANDS',
    source: 'plugins/code/functions/editor-actions.ts',
    enumerated: true,
  },
  {
    exportName: 'PCB_COMMANDS',
    source: 'plugins/pcb/functions/customisation/part-02.ts',
    enumerated: true,
  },
  {
    exportName: 'CLI_COMMANDS',
    source: 'plugins/pcb/functions/scripting.ts',
    enumerated: true,
    note: 'id is the CLI path (e.g. "pcb export gerbers"), not a dotted command id',
  },
  {
    exportName: 'MUSIC_COMMANDS',
    source: 'packages/lib/src/music-shell.ts',
    enumerated: true,
  },
  {
    exportName: 'REMOTE_COMMANDS',
    source: 'packages/client/src/lib/video-and-more.ts',
    enumerated: true,
    note: 'same export name and overlapping ids as video-extensions.ts REMOTE_COMMANDS',
  },
  {
    exportName: 'REMOTE_COMMANDS',
    source: 'packages/client/src/lib/video-extensions.ts',
    enumerated: true,
    note: 'same export name and overlapping ids as video-and-more.ts REMOTE_COMMANDS',
  },
  {
    exportName: 'KEYBOARD_COMMANDS',
    source: 'plugins/image/functions/image-access-formats/part-01.ts',
    enumerated: true,
  },
  {
    exportName: 'PCB_COMMANDS',
    source: 'plugins/pcb/functions/customisation.ts',
    enumerated: false,
    note: 're-export barrel; enumerated at pcb/functions/customisation/part-02.ts',
  },
  {
    exportName: 'KEYBOARD_COMMANDS',
    source: 'plugins/image/functions/image-access-formats.ts',
    enumerated: false,
    note: 're-export barrel; enumerated at image-access-formats/part-01.ts',
  },
  {
    exportName: 'KNOWN_COMMANDS',
    source: 'plugins/document/functions/equations.ts',
    enumerated: true,
    note: 'LaTeX macro vocabulary the equation editor accepts, a Set of names',
  },
  {
    exportName: 'MATH_COMMANDS',
    source: 'plugins/document/functions/symbols/equation-and-ink.ts',
    enumerated: false,
    note: 'second definition, identical to symbols/part-02.ts; enumerated there',
  },
  {
    exportName: 'PCB_COMMANDS',
    source: 'plugins/pcb/functions/customisation/pcb-commands.ts',
    enumerated: false,
    note: 'second definition, identical to customisation/part-02.ts; enumerated there',
  },
  {
    exportName: 'PCB_COMMANDS',
    source: 'packages/client/src/lib/kicad/customisation.ts',
    enumerated: false,
    note: 're-export barrel; enumerated at pcb/functions/customisation/part-02.ts',
  },
  {
    exportName: 'MAX_QUEUED_COMMANDS',
    source: 'packages/lib/src/music-devices.ts',
    enumerated: false,
    note: 'numeric queue cap, not a command array',
  },
  {
    exportName: 'MAX_QUEUED_COMMANDS',
    source: 'plugins/music/functions/music-devices.ts',
    enumerated: false,
    note: 'numeric queue cap, not a command array',
  },
  {
    exportName: 'MAX_DECLARED_COMMANDS',
    source: 'packages/client/src/lib/vscode-extension-commands.ts',
    enumerated: false,
    note: 'numeric manifest cap, not a command array',
  },
];

function commandEntries(
  source: string,
  ids: Iterable<string>,
  whenById?: ReadonlyMap<string, string>,
): UnifiedRegistryEntry[] {
  return [...ids].map((id) => {
    const when = whenById?.get(id);
    return {
      kind: 'command' as const,
      id,
      ...(when !== undefined ? { when } : {}),
      source,
    };
  });
}

export function enumerateCommandEntries(): UnifiedRegistryEntry[] {
  return [
    ...commandEntries(
      'plugins/cad/functions/customisation.ts#CAD_COMMANDS',
      CAD_COMMANDS.map((c) => c.id),
    ),
    ...commandEntries(
      'packages/client/src/lib/debug-commands.ts#DEBUG_COMMANDS',
      DEBUG_COMMANDS.map((c) => c.id),
      new Map(DEBUG_COMMANDS.map((c) => [c.id, c.when])),
    ),
    ...commandEntries(
      'plugins/document/functions/quick-access-toolbar.ts#QUICK_ACCESS_COMMANDS',
      QUICK_ACCESS_COMMANDS.map((c) => c.id),
    ),
    ...commandEntries(
      'plugins/document/functions/quick-access-toolbar.ts#DEFAULT_QUICK_ACCESS_COMMANDS',
      DEFAULT_QUICK_ACCESS_COMMANDS,
    ),
    ...commandEntries(
      'plugins/document/functions/symbols/part-02.ts#MATH_COMMANDS',
      Object.keys(MATH_COMMANDS),
    ),
    ...commandEntries(
      'plugins/code/functions/editor-actions.ts#EDITOR_ACTION_COMMANDS',
      EDITOR_ACTION_COMMANDS.map(([id]) => id),
    ),
    ...commandEntries(
      'plugins/pcb/functions/customisation/part-02.ts#PCB_COMMANDS',
      PCB_COMMANDS.map((c) => c.id),
    ),
    ...commandEntries(
      'plugins/pcb/functions/scripting.ts#CLI_COMMANDS',
      CLI_COMMANDS.map((c) => c.path),
    ),
    ...commandEntries(
      'packages/lib/src/music-shell.ts#MUSIC_COMMANDS',
      MUSIC_COMMANDS.map((c) => c.id),
    ),
    ...commandEntries(
      'packages/client/src/lib/video-and-more.ts#REMOTE_COMMANDS',
      VIDEO_AND_MORE_REMOTE_COMMANDS,
    ),
    ...commandEntries(
      'packages/client/src/lib/video-extensions.ts#REMOTE_COMMANDS',
      VIDEO_EXTENSIONS_REMOTE_COMMANDS,
    ),
    ...commandEntries(
      'plugins/image/functions/image-access-formats/part-01.ts#KEYBOARD_COMMANDS',
      KEYBOARD_COMMANDS.map((c) => c.id),
    ),
    ...commandEntries('plugins/document/functions/equations.ts#KNOWN_COMMANDS', KNOWN_COMMANDS),
  ];
}

/* ------------------------------------------------------------------ */
/* File-type extension sets (runtime import) + divergence              */
/* ------------------------------------------------------------------ */

/**
 * Every exported `*EXTENSIONS` name in the repo, classified like
 * `KNOWN_COMMAND_EXPORTS`. `domain` groups sets that claim to cover
 * the same file class, which is where divergence is meaningful.
 */
export interface KnownExtensionExport {
  exportName: string;
  source: string;
  enumerated: boolean;
  domain?: string;
  note?: string;
}

export const KNOWN_EXTENSION_EXPORTS: readonly KnownExtensionExport[] = [
  {
    exportName: 'DOCUMENT_FILE_EXTENSIONS',
    source: 'packages/lib/src/file-types.ts',
    enumerated: true,
    domain: 'document',
  },
  {
    exportName: 'DOCUMENT_EXTENSIONS',
    source: 'packages/server/src/document/shared-parts/part-01.ts',
    enumerated: true,
    domain: 'document',
  },
  {
    exportName: 'BINARY_EXTENSIONS',
    source: 'packages/server/src/document/shared-parts/part-01.ts',
    enumerated: true,
    domain: 'document-binary',
    note: 'binary subset of DOCUMENT_EXTENSIONS',
  },
  {
    exportName: 'BINARY_DOCUMENT_EXTENSIONS',
    source: 'packages/lib/src/document.ts',
    enumerated: true,
    domain: 'document-binary',
  },
  {
    exportName: 'IMAGE_EXTENSIONS',
    source: 'packages/lib/src/file-types.ts',
    enumerated: true,
    domain: 'image',
  },
  {
    exportName: 'IMAGE_EXTENSIONS',
    source: 'packages/lib/src/github-code.ts',
    enumerated: true,
    domain: 'image',
    note: 'registry image set plus svg',
  },
  {
    exportName: 'ILLUSTRATOR_EXTENSIONS',
    source: 'packages/lib/src/file-types.ts',
    enumerated: true,
    domain: 'illustrator',
  },
  {
    exportName: 'WIKI_EXTENSIONS',
    source: 'plugins/forge/functions/github-wiki.ts',
    enumerated: true,
    domain: 'wiki',
  },
  {
    exportName: 'ARTWORK_EXTENSIONS',
    source: 'plugins/music/functions/music-metadata-depth/artwork-candidate-names.ts',
    enumerated: true,
    domain: 'artwork',
  },
  {
    exportName: 'AUDIO_FILE_EXTENSIONS',
    source: 'packages/lib/src/music-formats.ts',
    enumerated: true,
    domain: 'audio',
  },
  {
    exportName: 'NATIVE_AUDIO_EXTENSIONS',
    source: 'packages/lib/src/music-formats.ts',
    enumerated: true,
    domain: 'audio',
  },
  {
    exportName: 'MUSIC_AUDIO_EXTENSIONS',
    source: 'packages/lib/src/music-shell.ts',
    enumerated: true,
    domain: 'audio',
  },
  {
    exportName: 'TAG_WRITEBACK_EXTENSIONS',
    source: 'packages/lib/src/music-formats.ts',
    enumerated: true,
    domain: 'audio',
  },
  {
    exportName: 'AUDIO_EXTENSIONS',
    source: 'packages/server/src/music/music-store-constants.ts',
    enumerated: true,
    domain: 'audio',
  },
  {
    exportName: 'VIDEO_EXTENSIONS',
    source: 'packages/client/src/lib/video-library.ts',
    enumerated: true,
    domain: 'video',
  },
  {
    exportName: 'VIDEO_FILE_EXTENSIONS',
    source: 'plugins/music/functions/video-open.ts',
    enumerated: true,
    domain: 'video',
  },
  {
    exportName: 'PLAYLIST_EXTENSIONS',
    source: 'plugins/music/functions/video-open.ts',
    enumerated: true,
    domain: 'playlist',
  },
  {
    exportName: 'SUBTITLE_EXTENSIONS',
    source: 'packages/client/src/lib/video-subtitles/part-01.ts',
    enumerated: true,
    domain: 'subtitle',
  },
  {
    exportName: 'DANGEROUS_EXTENSIONS',
    source: 'plugins/music/functions/music-privacy.ts',
    enumerated: true,
    domain: 'dangerous',
  },
  {
    exportName: 'PROJECT_EXTENSIONS',
    source: 'plugins/pcb/functions/project-lifecycle.ts',
    enumerated: true,
    domain: 'pcb-project',
  },
  {
    exportName: 'DOCUMENT_EXTENSIONS',
    source: 'packages/lib/src/document.ts',
    enumerated: false,
    note: 'alias of DOCUMENT_FILE_EXTENSIONS; enumerated there',
  },
  {
    exportName: 'DOCUMENT_FILE_EXTENSIONS',
    source: 'packages/client/src/lib/file-types.ts',
    enumerated: false,
    note: 're-export of lib/file-types; enumerated there',
  },
  {
    exportName: 'ILLUSTRATOR_EXTENSIONS',
    source: 'packages/client/src/lib/file-types.ts',
    enumerated: false,
    note: 're-export of lib/file-types; enumerated there',
  },
  {
    exportName: 'IMAGE_EXTENSIONS',
    source: 'packages/client/src/lib/file-types.ts',
    enumerated: false,
    note: 're-export of lib/file-types; enumerated there',
  },
  {
    exportName: 'MUSIC_FILE_EXTENSIONS',
    source: 'packages/client/src/lib/file-types.ts',
    enumerated: false,
    note: 'alias of AUDIO_FILE_EXTENSIONS; enumerated there',
  },
  {
    exportName: 'VIDEO_FILE_EXTENSIONS',
    source: 'packages/client/src/lib/file-types.ts',
    enumerated: false,
    note: 'derived bare form of VIDEO_EXTENSIONS; enumerated there',
  },
  {
    exportName: 'IMAGE_EXTENSIONS',
    source: 'packages/client/src/lib/video-metadata.ts',
    enumerated: false,
    note: 'derived dot-prefixed Set of lib/file-types IMAGE_EXTENSIONS',
  },
  {
    exportName: 'CLIENT_AUDIO_EXTENSIONS',
    source: 'packages/lib/src/music-residency-depth.ts',
    enumerated: false,
    note: 'alias of AUDIO_FILE_EXTENSIONS; enumerated there',
  },
  {
    exportName: 'WIKI_EXTENSIONS',
    source: 'packages/lib/src/github-wiki.ts',
    enumerated: false,
    note: 'second definition, identical to forge github-wiki; enumerated there',
  },
  {
    exportName: 'TAG_WRITEBACK_EXTENSIONS',
    source: 'plugins/music/functions/music-tag-writeback.ts',
    enumerated: false,
    note: 'second definition, identical to lib/music-formats; enumerated there',
  },
  {
    exportName: 'VIDEO_FILE_EXTENSIONS',
    source: 'packages/client/src/lib/video-open.ts',
    enumerated: false,
    note: 're-export barrel; enumerated at plugins/music/functions/video-open.ts',
  },
  {
    exportName: 'PLAYLIST_EXTENSIONS',
    source: 'packages/client/src/lib/video-open.ts',
    enumerated: false,
    note: 're-export barrel; enumerated at plugins/music/functions/video-open.ts',
  },
  {
    exportName: 'MEDIA_EXTENSIONS',
    source: 'packages/client/src/lib/video-network.ts',
    enumerated: false,
    note: 'regex literal, not an enumerable set',
  },
  {
    exportName: 'EXTENSIONS',
    source: 'packages/server/src/document-tools.ts',
    enumerated: false,
    note: 'record of pandoc format -> extension, not a file-type set',
  },
  {
    exportName: 'EXTENSIONS',
    source: 'plugins/3d/functions/images.ts',
    enumerated: false,
    note: 'texture wrap modes, not file extensions',
  },
  {
    exportName: 'FORMAT_EXTENSIONS',
    source: 'plugins/3d/functions/rendering/render-plan-types.ts',
    enumerated: false,
    note: 'record of render-format -> extension, not a file-type set; values repeat (exr)',
  },
  {
    exportName: 'MERGE_OUTPUT_EXTENSIONS',
    source: 'plugins/document/functions/mailings-output-names.ts',
    enumerated: false,
    note: 'record of merge-output kind -> extension, not a file-type set; values repeat (pdf)',
  },
  {
    exportName: 'FILE_EXTENSIONS',
    source: 'plugins/image/functions/image-presets/part-03.ts',
    enumerated: false,
    note: 'record of preset content type -> extension, not a file-type set',
  },
  {
    exportName: 'BUILTIN_EXTENSIONS',
    source: 'packages/client/src/lib/video-extensions.ts',
    enumerated: false,
    note: 'video extension manifests, not file extensions',
  },
  {
    exportName: 'BUILTIN_EXTENSIONS',
    source: 'packages/client/src/lib/vscode-builtin-extensions.ts',
    enumerated: false,
    note: 'VS Code builtin extension manifests, not file extensions',
  },
  {
    exportName: 'MAX_COLOR_EXTENSIONS',
    source: 'packages/client/src/lib/vscode-extension-colors.ts',
    enumerated: false,
    note: 'numeric cap, not a file-type set',
  },
];

interface ExtensionSet {
  source: string;
  domain: string;
  /** Raw values as written in code (dot-prefixed or not). */
  raw: readonly string[];
}

function extensionSets(): ExtensionSet[] {
  return [
    {
      source: 'packages/lib/src/file-types.ts#DOCUMENT_FILE_EXTENSIONS',
      domain: 'document',
      raw: DOCUMENT_FILE_EXTENSIONS,
    },
    {
      source: 'packages/server/src/document/shared-parts/part-01.ts#DOCUMENT_EXTENSIONS',
      domain: 'document',
      raw: [...SERVER_DOCUMENT_EXTENSIONS],
    },
    {
      source: 'packages/server/src/document/shared-parts/part-01.ts#BINARY_EXTENSIONS',
      domain: 'document-binary',
      raw: [...BINARY_EXTENSIONS],
    },
    {
      source: 'packages/lib/src/document.ts#BINARY_DOCUMENT_EXTENSIONS',
      domain: 'document-binary',
      raw: BINARY_DOCUMENT_EXTENSIONS,
    },
    {
      source: 'packages/lib/src/file-types.ts#IMAGE_EXTENSIONS',
      domain: 'image',
      raw: IMAGE_EXTENSIONS,
    },
    {
      source: 'packages/lib/src/github-code.ts#IMAGE_EXTENSIONS',
      domain: 'image',
      raw: [...GITHUB_IMAGE_EXTENSIONS],
    },
    {
      source: 'packages/lib/src/file-types.ts#ILLUSTRATOR_EXTENSIONS',
      domain: 'illustrator',
      raw: ILLUSTRATOR_EXTENSIONS,
    },
    {
      source: 'plugins/forge/functions/github-wiki.ts#WIKI_EXTENSIONS',
      domain: 'wiki',
      raw: WIKI_EXTENSIONS,
    },
    {
      source:
        'plugins/music/functions/music-metadata-depth/artwork-candidate-names.ts#ARTWORK_EXTENSIONS',
      domain: 'artwork',
      raw: ARTWORK_EXTENSIONS,
    },
    {
      source: 'packages/lib/src/music-formats.ts#AUDIO_FILE_EXTENSIONS',
      domain: 'audio',
      raw: AUDIO_FILE_EXTENSIONS,
    },
    {
      source: 'packages/lib/src/music-formats.ts#NATIVE_AUDIO_EXTENSIONS',
      domain: 'audio',
      raw: NATIVE_AUDIO_EXTENSIONS,
    },
    {
      source: 'packages/lib/src/music-shell.ts#MUSIC_AUDIO_EXTENSIONS',
      domain: 'audio',
      raw: MUSIC_AUDIO_EXTENSIONS,
    },
    {
      source: 'packages/server/src/music/music-store-constants.ts#AUDIO_EXTENSIONS',
      domain: 'audio',
      raw: [...SERVER_AUDIO_EXTENSIONS],
    },
    {
      source: 'packages/lib/src/music-formats.ts#TAG_WRITEBACK_EXTENSIONS',
      domain: 'audio',
      raw: TAG_WRITEBACK_EXTENSIONS,
    },
    {
      source: 'packages/client/src/lib/video-library.ts#VIDEO_EXTENSIONS',
      domain: 'video',
      raw: [...VIDEO_EXTENSIONS],
    },
    {
      source: 'plugins/music/functions/video-open.ts#VIDEO_FILE_EXTENSIONS',
      domain: 'video',
      raw: VIDEO_FILE_EXTENSIONS,
    },
    {
      source: 'plugins/music/functions/video-open.ts#PLAYLIST_EXTENSIONS',
      domain: 'playlist',
      raw: PLAYLIST_EXTENSIONS,
    },
    {
      source: 'packages/client/src/lib/video-subtitles/part-01.ts#SUBTITLE_EXTENSIONS',
      domain: 'subtitle',
      raw: SUBTITLE_EXTENSIONS,
    },
    {
      source: 'plugins/music/functions/music-privacy.ts#DANGEROUS_EXTENSIONS',
      domain: 'dangerous',
      raw: [...DANGEROUS_EXTENSIONS],
    },
    {
      source: 'plugins/pcb/functions/project-lifecycle.ts#PROJECT_EXTENSIONS',
      domain: 'pcb-project',
      raw: PROJECT_EXTENSIONS,
    },
  ];
}

/** Normalised extension id: no leading dot, lower-case. */
export function normalizeExtension(raw: string): string {
  return raw.replace(/^\./, '').toLowerCase();
}

export function enumerateFileExtensionEntries(): UnifiedRegistryEntry[] {
  return extensionSets().flatMap((set) =>
    set.raw.map((raw) => ({
      kind: 'file-extension' as const,
      id: normalizeExtension(raw),
      source: set.source,
    })),
  );
}

export interface ExtensionSetReport {
  source: string;
  domain: string;
  count: number;
  /** Whether raw values are dot-prefixed, bare, or mixed. */
  dotStyle: 'dot' | 'bare' | 'mixed';
  extensions: string[];
}

export interface ExtensionDivergence {
  domain: string;
  sets: ExtensionSetReport[];
  /** Extensions present in some but not all sets of the domain. */
  divergent: Array<{ extension: string; presentIn: string[]; absentFrom: string[] }>;
}

/**
 * Per-domain divergence between extension sets that claim the same
 * file class. An empty `divergent` list means the sets agree
 * exactly (after dot/case normalisation); dot-style disagreement
 * is reported per set regardless.
 */
export function fileExtensionDivergence(): ExtensionDivergence[] {
  const byDomain = new Map<string, ExtensionSetReport[]>();
  for (const set of extensionSets()) {
    const dotted = set.raw.filter((raw) => raw.startsWith('.')).length;
    const report: ExtensionSetReport = {
      source: set.source,
      domain: set.domain,
      count: set.raw.length,
      dotStyle: dotted === 0 ? 'bare' : dotted === set.raw.length ? 'dot' : 'mixed',
      extensions: [...new Set(set.raw.map(normalizeExtension))].sort(),
    };
    const list = byDomain.get(set.domain) ?? [];
    list.push(report);
    byDomain.set(set.domain, list);
  }
  return [...byDomain.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([domain, sets]) => {
      const all = new Set(sets.flatMap((set) => set.extensions));
      const divergent = [...all]
        .sort()
        .map((extension) => ({
          extension,
          presentIn: sets.filter((s) => s.extensions.includes(extension)).map((s) => s.source),
          absentFrom: sets.filter((s) => !s.extensions.includes(extension)).map((s) => s.source),
        }))
        .filter((row) => row.absentFrom.length > 0);
      return { domain, sets, divergent };
    });
}

/* ------------------------------------------------------------------ */
/* Keybinding / context-menu profiles (.data/resourcepacks)            */
/* ------------------------------------------------------------------ */

interface ProfileDoc {
  kind?: string;
  settings?: Record<string, unknown>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** Resource pack names under `.data/resourcepacks`, sorted. */
export function listResourcePacks(root: string): string[] {
  return readdirSync(path.join(root, '.data/resourcepacks'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export interface ProfileEnumeration {
  entries: UnifiedRegistryEntry[];
  /** Packs whose keybindings profile declares no overrides. */
  emptyKeybindingPacks: string[];
  /** Packs whose context-menu profile declares no targets. */
  emptyContextMenuPacks: string[];
}

/**
 * Enumerate keybinding overrides (with their when-clauses) and
 * context-menu targets/action references from every resource
 * pack's `profiles/keybindings.yaml` and
 * `profiles/context-menu.yaml`. Packs with empty profiles are
 * named in the result: an empty profile contributes no entries,
 * which is a coverage fact the explorer must not mistake for
 * "profile exercised".
 */
function keybindingEntries(
  root: string,
  pack: string,
): { entries: UnifiedRegistryEntry[]; empty: boolean } {
  const source = `.data/resourcepacks/${pack}/profiles/keybindings.yaml`;
  const doc = parseYaml<ProfileDoc>(readFileSync(path.join(root, source), 'utf8'));
  const overrides = asRecord(doc.settings?.['keybindings.overrides']);
  const whenClauses = asRecord(doc.settings?.['keybindings.whenClauses']);
  const entries: UnifiedRegistryEntry[] = [];
  for (const id of Object.keys(overrides).sort()) {
    const when = whenClauses[id];
    entries.push({
      kind: 'keybinding',
      id,
      ...(typeof when === 'string' ? { when } : {}),
      source,
    });
  }
  // When-clauses for commands with no override in this pack are
  // still registry facts; surface them rather than dropping.
  for (const id of Object.keys(whenClauses).sort()) {
    if (id in overrides) continue;
    const when = whenClauses[id];
    entries.push({
      kind: 'keybinding',
      id,
      ...(typeof when === 'string' ? { when } : {}),
      source: `${source}#whenClauses-only`,
    });
  }
  return { entries, empty: Object.keys(overrides).length === 0 };
}

function contextMenuEntries(
  root: string,
  pack: string,
): { entries: UnifiedRegistryEntry[]; empty: boolean } {
  const source = `.data/resourcepacks/${pack}/profiles/context-menu.yaml`;
  const doc = parseYaml<ProfileDoc>(readFileSync(path.join(root, source), 'utf8'));
  const menu = asRecord(doc.settings?.['general.contextMenu']);
  const targets = asRecord(menu.targets);
  const entries: UnifiedRegistryEntry[] = [];
  for (const target of Object.keys(targets).sort()) {
    entries.push({ kind: 'context-menu-target', id: target, source });
    const spec = asRecord(targets[target]);
    const actionIds = new Set<string>([
      ...asStringArray(spec.hidden),
      ...asStringArray(spec.order),
      ...Object.keys(asRecord(spec.labels)),
    ]);
    for (const id of [...actionIds].sort()) {
      entries.push({ kind: 'context-menu-action', id, when: target, source });
    }
  }
  for (const action of Array.isArray(menu.customActions) ? menu.customActions : []) {
    const id = asRecord(action).id;
    if (typeof id === 'string') {
      entries.push({
        kind: 'context-menu-action',
        id,
        source: `${source}#customActions`,
      });
    }
  }
  return { entries, empty: Object.keys(targets).length === 0 };
}

export function enumerateProfileEntries(root: string): ProfileEnumeration {
  const entries: UnifiedRegistryEntry[] = [];
  const emptyKeybindingPacks: string[] = [];
  const emptyContextMenuPacks: string[] = [];
  for (const pack of listResourcePacks(root)) {
    const keybindings = keybindingEntries(root, pack);
    entries.push(...keybindings.entries);
    if (keybindings.empty) emptyKeybindingPacks.push(pack);
    const contextMenu = contextMenuEntries(root, pack);
    entries.push(...contextMenu.entries);
    if (contextMenu.empty) emptyContextMenuPacks.push(pack);
  }
  return { entries, emptyKeybindingPacks, emptyContextMenuPacks };
}

/* ------------------------------------------------------------------ */
/* Whole-registry enumeration + accounting                             */
/* ------------------------------------------------------------------ */

export interface RegistryEnumeration {
  entries: UnifiedRegistryEntry[];
  countsByKind: Record<RegistryKind, number>;
  profiles: ProfileEnumeration;
  trpc: TrpcEnumeration;
}

/** Enumerate every registry into unified entries. */
export function enumerateAllRegistries(root: string = repoRoot()): RegistryEnumeration {
  const profiles = enumerateProfileEntries(root);
  const trpc = enumerateTrpcProcedures(root);
  const entries: UnifiedRegistryEntry[] = [
    ...enumeratePanelEntries(),
    ...enumerateSettingEntries(),
    ...profiles.entries,
    ...enumerateCommandEntries(),
    ...enumerateFileExtensionEntries(),
    ...trpc.procedures,
  ];
  const countsByKind = {} as Record<RegistryKind, number>;
  for (const entry of entries) {
    countsByKind[entry.kind] = (countsByKind[entry.kind] ?? 0) + 1;
  }
  return { entries, countsByKind, profiles, trpc };
}

export interface DuplicateEntryGroup {
  kind: RegistryKind;
  id: string;
  sources: string[];
}

/**
 * `(kind, id)` pairs defined by more than one source. These are
 * gaps for formulation track A / Patrik, not errors this unit
 * fixes: the explorer keys entries by `uniqueEntryKey` until a
 * canonical registry makes ids unique.
 */
export function duplicateEntryGroups(
  entries: readonly UnifiedRegistryEntry[],
): DuplicateEntryGroup[] {
  const byKey = new Map<string, DuplicateEntryGroup>();
  for (const entry of entries) {
    const key = `${entry.kind}:${entry.id}`;
    const group = byKey.get(key) ?? { kind: entry.kind, id: entry.id, sources: [] };
    if (!group.sources.includes(entry.source)) group.sources.push(entry.source);
    byKey.set(key, group);
  }
  return [...byKey.values()]
    .filter((group) => group.sources.length > 1)
    .sort((a, b) => `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`));
}
