import { useEffect, useRef } from 'react';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { openPanel, type PanelId } from '@/lib/layout';
import { runActiveToolbarAction } from '@/lib/run-active-toolbar-action';
import { runCommandById } from '@/lib/run-command-by-id';
import { useTRPCClient } from '@/lib/trpc';

/**
 * Executes MCP UI-intent commands queued by agents
 * (.agents/notes/plans/mcp-app-api.md) through the same registries a click
 * uses: open panel, keybinding command, toolbar/context action.
 */
export function McpUiCommandHost() {
  const client = useTRPCClient();
  const { data: session } = useSession();
  const userId = session?.user.id ?? null;
  const running = useRef(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (cancelled) return;
      // Back off on failure (2s -> 30s cap) instead of hammering a
      // struggling API/DB every 2s; success resets to the 2s cadence.
      const delay = Math.min(2000 * 2 ** failures, 30_000);
      timer = setTimeout(() => void poll(), delay);
    };
    const poll = async () => {
      if (running.current || cancelled) return;
      if (document.visibilityState === 'hidden') {
        schedule();
        return;
      }
      running.current = true;
      try {
        const commands = await client.mcp.pendingUiCommands.query();
        for (const command of commands) {
          if (cancelled) return;
          let result = 'unknown-kind';
          try {
            if (command.kind === 'open-panel') {
              openPanel(command.target as PanelId);
              result = 'opened';
            } else if (command.kind === 'run-command') {
              result = runCommandById(command.target) ? 'ran' : 'unknown-command';
            } else if (command.kind === 'run-toolbar-action') {
              result = runActiveToolbarAction(command.target) ? 'ran' : 'unknown-action';
            }
          } catch (error) {
            reportCaughtError('run mcp ui command', error);
            result = `error: ${error instanceof Error ? error.message : String(error)}`;
          }
          await client.mcp.ackUiCommand.mutate({ id: command.id, result });
        }
        failures = 0;
      } catch {
        // Offline / session expired / API 500: retry with backoff.
        failures += 1;
      } finally {
        running.current = false;
        schedule();
      }
    };
    fireAndForget('poll mcp ui commands', poll());
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [client, userId]);

  return null;
}
