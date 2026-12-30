/**
 * Scripting router (slice 18, §12): examples/API/CLI catalogue,
 * safety scan, plugin discovery, sandboxed Python runs
 * (host-access gated) and the headless CLI. Auto-projected as
 * `kicad.scripting.*` MCP tools. Execution lives in
 * `kicad-script-runner.ts`.
 */

import { discoverPlugins } from '@dockflow/client/lib/kicad/discover-plugins';
import { mergePluginScopes } from '@dockflow/client/lib/kicad/merge-plugin-scopes';
import { parsePluginMetadata } from '@dockflow/client/lib/kicad/parse-plugin-metadata';
import { scanScriptSafety } from '@dockflow/client/lib/kicad/scan-script-safety';
import {
  CLI_COMMANDS,
  EXAMPLE_SCRIPTS,
  PCBNEW_API_SURFACE,
} from '@dockflow/client/lib/kicad/scripting';
import { z } from 'zod';
import { executeCli } from './execute-cli';
import { boardInput, toBoard } from './kicad-board-input';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { hostProcedure, protectedProcedure, t } from './procedure';
import { runPythonScript } from './run-python-script';

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

const pluginFileInput = z.object({
  path: z.string().max(512),
  content: z.string().max(1_048_576),
});
const designInput = z.object({
  board: boardInput,
  schematic: schematicInput,
  projectName: z.string().max(128).default('dockflow'),
});

export const kicadScriptingRouter = t.router({
  examples: protectedProcedure.query(() => EXAMPLE_SCRIPTS),
  apiSurface: protectedProcedure.query(() => PCBNEW_API_SURFACE),
  cliCatalogue: protectedProcedure.query(() => CLI_COMMANDS),
  scan: protectedProcedure
    .input(z.object({ source: z.string().max(262_144) }))
    .query(({ input }) => ({ findings: scanScriptSafety(input.source) })),
  parsePlugin: protectedProcedure
    .input(
      z.object({
        metadata: z.string().max(262_144),
        scope: z.enum(['project', 'account']).default('project'),
        root: z.string().max(512).default('plugin'),
      }),
    )
    .query(({ input }) => parsePluginMetadata(input.metadata, input.scope, input.root)),
  discoverPlugins: protectedProcedure
    .input(
      z.object({
        projectFiles: z.array(pluginFileInput).max(512).default([]),
        accountFiles: z.array(pluginFileInput).max(512).default([]),
      }),
    )
    .query(({ input }) =>
      mergePluginScopes(
        discoverPlugins(input.projectFiles, 'project'),
        discoverPlugins(input.accountFiles, 'account'),
      ),
    ),
  run: hostProcedure
    .input(
      designInput.extend({
        source: z.string().min(1).max(262_144),
        pluginCommand: z.string().max(256).optional(),
      }),
    )
    .mutation(({ input }) =>
      runPythonScript({
        source: input.source,
        board: toBoard(input.board),
        schematic: toSchematic(input.schematic),
        projectName: input.projectName,
        pluginCommand: input.pluginCommand,
      }),
    ),
  cli: protectedProcedure
    .input(designInput.extend({ commandLine: z.string().min(1).max(1024) }))
    .mutation(({ input }) =>
      executeCli({
        commandLine: input.commandLine,
        board: toBoard(input.board),
        schematic: toSchematic(input.schematic),
        projectName: input.projectName,
      }),
    ),
});
