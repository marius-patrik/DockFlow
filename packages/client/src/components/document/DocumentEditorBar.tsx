import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import type { ProofingIssue, ProofingResult } from '@/lib/document/proofing';
import { useTRPCClient } from '@/lib/trpc';

/**
 * Transient Editor pane (find-bar pattern): Word Editor score and
 * category counts from the server proofing engine, issue list with
 * click-to-select, apply-fix and ignore. Opened from Editing → Editor…
 * and F7.
 */

interface BlockRef {
  pos: number;
  text: string;
}

function collectBlocks(editor: Editor): BlockRef[] {
  const blocks: BlockRef[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.isTextblock) {
      blocks.push({ pos, text: node.textContent });
      return false;
    }
    return true;
  });
  return blocks;
}

export function DocumentEditorBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t } = useTranslation();
  const client = useTRPCClient();
  const [result, setResult] = useState<ProofingResult | null>(null);
  const [blocks, setBlocks] = useState<BlockRef[]>([]);
  const [ignored, setIgnored] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = useCallback(async () => {
    setBusy(true);
    setFailed(false);
    const collected = collectBlocks(editor);
    setBlocks(collected);
    try {
      setResult(
        await client.document.proofing.analyze.mutate({
          paragraphs: collected.map((block) => block.text),
        }),
      );
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [client, editor]);

  useEffect(() => {
    fireAndForget('run document proofing', run());
  }, [run]);

  const rangeOf = (issue: ProofingIssue) => {
    const block = blocks[issue.paragraph];
    if (!block) return null;
    const from = block.pos + 1 + issue.start;
    return { from, to: block.pos + 1 + issue.end };
  };

  const select = (issue: ProofingIssue) => {
    const range = rangeOf(issue);
    if (range) editor.chain().focus().setTextSelection(range).scrollIntoView().run();
  };

  const applyFix = (issue: ProofingIssue) => {
    const range = rangeOf(issue);
    if (!range || issue.fix === undefined) return;
    editor.chain().focus().setTextSelection(range).insertContent(issue.fix).run();
    fireAndForget('run document proofing', run());
  };

  const visible = (result?.issues ?? []).filter((issue) => !ignored.has(issue.id));

  return (
    <div className="flex max-h-72 shrink-0 flex-col gap-2 overflow-auto border-b border-border bg-(--shell-background) px-2 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{t('document.editorPane', 'Editor')}</span>
        {result ? (
          <span>
            {t('document.editorScore', {
              score: result.score,
              defaultValue: `Editor score ${result.score}%`,
            })}
            {' · '}
            {t('document.editorWords', {
              count: result.wordCount,
              defaultValue: `${result.wordCount} words`,
            })}
          </span>
        ) : null}
        {result?.categories
          .filter((entry) => entry.count > 0)
          .map((entry) => (
            <span key={entry.category} className="rounded-full border border-border px-2 py-0.5">
              {t(`document.proofingCategory.${entry.category}`, entry.category)}: {entry.count}
            </span>
          ))}
        <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={busy} onClick={run}>
          {busy
            ? t('document.editorChecking', 'Checking…')
            : t('document.editorRecheck', 'Recheck')}
        </Button>
        <span className="flex-1" />
        <Button size="sm" variant="ghost" className="h-7 px-1" onClick={onClose}>
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
        </Button>
      </div>
      {failed ? (
        <p className="text-destructive">
          {t('document.editorFailed', 'Proofing failed. Recheck to try again.')}
        </p>
      ) : null}
      {result && visible.length === 0 ? (
        <p className="opacity-70">{t('document.editorClean', 'No issues found. Nice writing.')}</p>
      ) : null}
      {visible.map((issue) => (
        <div key={issue.id} className="flex items-center gap-2">
          <span className="w-24 shrink-0 opacity-60">
            {t(`document.proofingCategory.${issue.category}`, issue.category)}
          </span>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="min-w-0 flex-1 truncate text-start hover:underline"
            onClick={() => select(issue)}
          >
            {issue.message} <span className="opacity-60">…{issue.excerpt}…</span>
          </Button>
          {issue.fix !== undefined ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              onClick={() => applyFix(issue)}
            >
              {t('document.editorApplyFix', { fix: issue.fix, defaultValue: `Fix: ${issue.fix}` })}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-xs"
            onClick={() => setIgnored((previous) => new Set(previous).add(issue.id))}
          >
            {t('document.editorIgnore', 'Ignore')}
          </Button>
        </div>
      ))}
    </div>
  );
}
