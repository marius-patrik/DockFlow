import { Button } from '@dockflow/lib/components/ui/button';
import type { CommandBlock } from '@dockflow/plugin-terminal/functions/terminal-blocks/fold-command-block';
import { cwdBasename } from '@dockflow/plugin-terminal/functions/terminal-sessions/terminal-tab-title';
import { ArrowUpToLine, Copy, FileOutput, Play, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * Command blocks drawer (Terminal UX P2, Warp-style): every finished
 * command as a block with cwd, exit code, duration and captured
 * output, plus per-command actions — copy command, copy output,
 * re-run, scroll the terminal to the command.
 */
export function CommandBlocksDrawer({
  blocks,
  runningCommand,
  shellIntegration,
  onCopy,
  onRerun,
  onScrollTo,
  onClose,
}: {
  blocks: CommandBlock[];
  runningCommand: string | null;
  shellIntegration: boolean;
  onCopy: (text: string) => void;
  onRerun: (command: string) => void;
  onScrollTo: (block: CommandBlock) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const actionClass = 'flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-accent';
  return (
    <div className="absolute top-0 end-0 z-10 flex h-full w-[min(22rem,88%)] flex-col border-s bg-background/95 shadow-(--sheet-shadow) backdrop-blur">
      <div className="flex items-center gap-1 border-b px-2.5 py-1.5">
        <span className="min-w-0 flex-1 truncate text-xs font-medium">
          {t('terminalPanel.blocks')}
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          type="button"
          aria-label={t('terminalPanel.close')}
          onClick={onClose}
          className={actionClass}
        >
          <X className="size-3.5" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {runningCommand ? (
          <div className="mb-1.5 rounded-md border border-dashed px-2.5 py-2">
            <div className="truncate font-mono text-xs">{runningCommand}</div>
            <div className="mt-1 text-caption text-muted-foreground">
              {t('terminalPanel.blocksRunning')}
            </div>
          </div>
        ) : null}
        {blocks.length === 0 && !runningCommand ? (
          <p className="px-2 py-3 text-xs text-muted-foreground">
            {shellIntegration
              ? t('terminalPanel.blocksEmpty')
              : t('terminalPanel.blocksNeedsIntegration')}
          </p>
        ) : (
          blocks.map((block) => (
            <div key={block.id} className="mb-1.5 rounded-md border px-2.5 py-2">
              <div className="flex items-start gap-1">
                <span
                  aria-hidden
                  className={`mt-1 size-2 shrink-0 rounded-full ${
                    block.exitCode === 0 ? 'bg-success' : 'bg-destructive'
                  }`}
                />
                <span className="min-w-0 flex-1 font-mono text-xs break-all">{block.command}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-caption text-muted-foreground">
                {block.cwd ? (
                  <span className="truncate font-mono">{cwdBasename(block.cwd)}</span>
                ) : null}
                {block.exitCode !== null ? (
                  <span className={block.exitCode === 0 ? '' : 'text-destructive'}>
                    {t('terminalPanel.exitCode', { code: block.exitCode })}
                  </span>
                ) : null}
                <span>
                  {t('terminalPanel.blockDuration', {
                    seconds: Math.max(0, (block.endedAt - block.startedAt) / 1000).toFixed(1),
                  })}
                </span>
              </div>
              {block.output ? (
                <pre className="mt-1.5 max-h-32 overflow-auto rounded bg-muted/50 px-2 py-1.5 font-mono text-caption whitespace-pre-wrap">
                  {block.output}
                </pre>
              ) : null}
              <div className="mt-1.5 flex items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  type="button"
                  aria-label={t('terminalPanel.blockCopyCommand')}
                  onClick={() => onCopy(block.command)}
                  className={actionClass}
                >
                  <Copy className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  type="button"
                  aria-label={t('terminalPanel.blockCopyOutput')}
                  onClick={() => onCopy(block.output)}
                  className={actionClass}
                >
                  <FileOutput className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  type="button"
                  aria-label={t('terminalPanel.blockRerun')}
                  onClick={() => onRerun(block.command)}
                  className={actionClass}
                >
                  <Play className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  type="button"
                  aria-label={t('terminalPanel.blockScrollTo')}
                  onClick={() => onScrollTo(block)}
                  className={actionClass}
                >
                  <ArrowUpToLine className="size-3.5" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
