import { useEffect, useRef } from 'react';
import { useSession } from '@/lib/auth-client';
import { runCommandById } from '@/lib/keybindings';
import { openPanel, type PanelId } from '@/lib/layout';
import { runActiveToolbarAction } from '@/lib/toolbar';
import { useTRPCClient } from '@/lib/trpc';

/**
 * Executes MCP UI-intent commands queued by agents
 * (docs/plans/mcp-app-api.md) through the same registries a click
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
    const poll = async () => {
      if (running.current) return;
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
            result = `error: ${error instanceof Error ? error.message : String(error)}`;
          }
          await client.mcp.ackUiCommand.mutate({ id: command.id, result });
        }
      } catch {
        // Offline / session expired: next poll retries.
      } finally {
        running.current = false;
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [client, userId]);

  return null;
}
