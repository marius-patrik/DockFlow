import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { memo, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CodeBlock } from '@/components/hairline/code-block';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { openFileInEditor } from '@/lib/layout';
import { openPanel } from '@/lib/layout/panels';
import { splitMarkdownBlocks } from '@/lib/markdown/split-markdown-blocks';
import { codeBlockRunCommand } from '@/lib/panel-ux/code-block-run-command';
import { codeBlockScratchPaths } from '@/lib/panel-ux/code-block-scratch-paths';
import { confirmDestructiveEnabled } from '@/lib/settings';
import { useTRPCClient } from '@/lib/trpc';
import { withContentKeys } from '@/lib/with-content-keys';

/**
 * Small, dependency-free Markdown renderer (no markdown lib in the stack).
 *
 * Builds React nodes only — model/user text is never injected as HTML, so
 * there is no XSS surface. Supported: headings, bold/italic/strikethrough,
 * inline code, fenced code blocks (hairline CodeBlock), ordered/unordered
 * and task lists (nested by indent), links, images, blockquotes, tables,
 * horizontal rules and line breaks. Not supported: raw HTML (shown as
 * text), footnotes, reference links, setext headings, HTML entities beyond
 * what React escapes, and exotic nesting (lists inside blockquotes/tables).
 */

const SAFE_URL = /^(https?:\/\/|mailto:|\/|#)/i;
const SAFE_IMAGE_URL = /^(https?:\/\/|data:image\/)/i;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // One pass over the inline constructs, earliest match wins.
  const pattern =
    /(`+)([\s\S]*?)\1|!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|\*([^*\n]+)\*|_([^_\n]+)_|(https?:\/\/[^\s<>()[\]]+)/g;
  let last = 0;
  let index = 0;
  for (const match of text.matchAll(pattern)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > last) nodes.push(text.slice(last, matchIndex));
    const key = `${keyPrefix}-${index++}`;
    const [
      ,
      ticks,
      code,
      imageAlt,
      imageUrl,
      linkText,
      linkUrl,
      boldStar,
      boldUnder,
      strike,
      italicStar,
      italicUnder,
      bareUrl,
    ] = match;
    if (ticks !== undefined) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-muted px-1 py-0.5 font-mono text-relative-sm break-words"
        >
          {code}
        </code>,
      );
    } else if (imageUrl !== undefined) {
      nodes.push(
        SAFE_IMAGE_URL.test(imageUrl) ? (
          <img
            key={key}
            src={imageUrl}
            alt={imageAlt ?? ''}
            className="my-1 aspect-[4/3] max-h-80 w-full max-w-xl rounded-md border border-border object-contain"
          />
        ) : (
          (imageAlt ?? '')
        ),
      );
    } else if (linkUrl !== undefined) {
      nodes.push(
        SAFE_URL.test(linkUrl) ? (
          <a
            key={key}
            href={linkUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
          >
            {renderInline(linkText ?? '', key)}
          </a>
        ) : (
          (linkText ?? '')
        ),
      );
    } else if (boldStar !== undefined || boldUnder !== undefined) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {renderInline(boldStar ?? boldUnder ?? '', key)}
        </strong>,
      );
    } else if (strike !== undefined) {
      nodes.push(<del key={key}>{renderInline(strike, key)}</del>);
    } else if (italicStar !== undefined || italicUnder !== undefined) {
      nodes.push(<em key={key}>{renderInline(italicStar ?? italicUnder ?? '', key)}</em>);
    } else if (bareUrl !== undefined) {
      const trimmed = bareUrl.replace(/[.,;:!?]+$/, '');
      nodes.push(
        <a
          key={key}
          href={trimmed}
          target="_blank"
          rel="noreferrer noopener"
          className="font-medium break-all text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
        >
          {trimmed}
        </a>,
      );
      if (trimmed.length < bareUrl.length) nodes.push(bareUrl.slice(trimmed.length));
    }
    last = matchIndex + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/** Inline rendering with hard line breaks preserved. */
function renderLines(text: string, keyPrefix: string): ReactNode[] {
  const lines = text.split('\n');
  return withContentKeys(lines, (line) => line).flatMap(({ key, item: line }, index) => [
    ...(index > 0 ? [<br key={`${keyPrefix}-br-${key}`} />] : []),
    ...renderInline(line, `${keyPrefix}-${key}`),
  ]);
}

interface ListItem {
  indent: number;
  ordered: boolean;
  text: string;
  children: ListItem[];
}

function buildList(items: ListItem[], start: number, indent: number): [ListItem[], number] {
  const level: ListItem[] = [];
  let index = start;
  while (index < items.length) {
    const item = items[index];
    if (!item || item.indent < indent) break;
    if (item.indent > indent) {
      const [children, next] = buildList(items, index, item.indent);
      const parent = level[level.length - 1];
      if (parent) parent.children.push(...children);
      else level.push(...children);
      index = next;
      continue;
    }
    level.push(item);
    index++;
  }
  return [level, index];
}

function renderList(items: ListItem[], keyPrefix: string): ReactNode {
  const ordered = items[0]?.ordered ?? false;
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <Tag
      className={`flex flex-col gap-1 ps-5 ${ordered ? 'list-decimal' : 'list-disc'} marker:text-muted-foreground`}
    >
      {withContentKeys(items, (item) => `${item.indent}:${item.text}`).map(({ key, item }) => {
        const task = item.text.match(/^\[([ xX])\]\s+(.*)$/);
        return (
          <li key={`${keyPrefix}-${key}`} className="leading-prose">
            {task ? (
              <span className="flex items-start gap-2">
                <Checkbox
                  checked={task[1]?.toLowerCase() === 'x'}
                  disabled
                  className="mt-1 shrink-0"
                />
                <span
                  className={
                    task[1]?.toLowerCase() === 'x' ? 'text-muted-foreground line-through' : ''
                  }
                >
                  {renderInline(task[2] ?? '', `${keyPrefix}-${key}`)}
                </span>
              </span>
            ) : (
              renderInline(item.text, `${keyPrefix}-${key}`)
            )}
            {item.children.length > 0 ? (
              <div className="mt-1">{renderList(item.children, `${keyPrefix}-${key}`)}</div>
            ) : null}
          </li>
        );
      })}
    </Tag>
  );
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());
}

const HEADING_CLASSES = [
  'text-xl font-semibold tracking-tight',
  'text-lg font-semibold tracking-tight',
  'text-base font-semibold',
  'text-sm font-semibold',
  'text-sm font-semibold',
  'text-xs font-semibold uppercase tracking-wide text-muted-foreground',
];

function MarkdownBlock({
  text,
  streaming = false,
}: {
  text: string;
  streaming?: boolean | undefined;
}) {
  const { t } = useTranslation();
  const client = useTRPCClient();
  // Open a code block in the editor as a scratch snippet: first free
  // candidate path wins, an identical existing snippet is reused, and
  // an earlier snippet is never overwritten (UX §20 Agent, row 63).
  const [pendingRun, setPendingRun] = useState<string | null>(null);
  // Write the snippet (reusing an identical one, never overwriting)
  // and return its exact path.
  const writeSnippet = async (code: string, language: string | undefined): Promise<string> => {
    for (const path of codeBlockScratchPaths(language)) {
      try {
        const existing = await client.files.read.query({ path });
        if (existing.content === code) return path;
      } catch {
        await client.files.write.mutate({ path, content: code });
        return path;
      }
    }
    throw new Error('no free snippet path');
  };
  const openCodeInEditor = async (code: string, language: string | undefined) => {
    try {
      openFileInEditor(await writeSnippet(code, language), { permanent: true });
    } catch (error) {
      toast.add({
        title: t('panelUx.openCodeFailed'),
        description: error instanceof Error ? error.message : String(error),
      });
    }
  };
  // Run (UX §20 Agent panel): write the snippet first so the exact
  // command can be confirmed, then run it in the terminal panel.
  // The confirm step follows the confirm-destructive setting.
  const runCode = async (code: string, language: string | undefined) => {
    try {
      const path = await writeSnippet(code, language);
      const command = codeBlockRunCommand(language, path);
      if (!command) return;
      if (confirmDestructiveEnabled()) setPendingRun(command);
      else dispatchRun(command);
    } catch (error) {
      toast.add({
        title: t('panelUx.runCodeFailed'),
        description: error instanceof Error ? error.message : String(error),
      });
    }
  };
  const dispatchRun = (command: string) => {
    setPendingRun(null);
    openPanel('terminal');
    window.dispatchEvent(new CustomEvent('dockflow:terminal-run', { detail: { command } }));
  };
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;
  let blockIndex = 0;
  const key = () => `md-${blockIndex++}`;

  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (!line.trim()) {
      index++;
      continue;
    }

    // Fenced code block (an unclosed fence while streaming runs to the end).
    const fence = line.match(/^```(\S*)\s*$/);
    if (fence) {
      const codeLines: string[] = [];
      index++;
      while (index < lines.length && !/^```\s*$/.test(lines[index] ?? '')) {
        codeLines.push(lines[index] ?? '');
        index++;
      }
      index++; // closing fence (or past the end)
      const code = codeLines.join('\n');
      const language = fence[1] || undefined;
      const runnable = !streaming && codeBlockRunCommand(language, 'snippet') !== null;
      blocks.push(
        <div key={key()} className="flex flex-col">
          <CodeBlock
            code={code}
            language={language}
            streaming={streaming}
            collapseAfter={24}
            className="my-1"
            data-agent-code-block=""
            openLabel={t('panelUx.openCodeInEditor')}
            onOpenInEditor={() => openCodeInEditor(code, language)}
          />
          {runnable && pendingRun === null ? (
            <span className="flex justify-end">
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-1.5 text-xs"
                onClick={() => void runCode(code, language)}
              >
                {t('panelUx.runCode')}
              </Button>
            </span>
          ) : null}
          {runnable && pendingRun !== null ? (
            <span className="flex flex-wrap items-center justify-end gap-1.5 text-xs">
              <code className="min-w-0 truncate font-mono text-muted-foreground">{pendingRun}</code>
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-1.5 text-xs"
                onClick={() => setPendingRun(null)}
              >
                {t('panelUx.permissionCancel')}
              </Button>
              <Button
                size="sm"
                className="h-6 px-1.5 text-xs"
                onClick={() => dispatchRun(pendingRun)}
              >
                {t('panelUx.runCodeConfirm')}
              </Button>
            </span>
          ) : null}
        </div>,
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = (heading[1] ?? '#').length;
      const Tag = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      blocks.push(
        <Tag
          key={key()}
          data-heading={level}
          className={`${HEADING_CLASSES[level - 1]} mt-2 first:mt-0`}
        >
          {renderInline(heading[2] ?? '', key())}
        </Tag>,
      );
      index++;
      continue;
    }

    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push(<hr key={key()} className="border-border" />);
      index++;
      continue;
    }

    // Table: header row + separator row.
    const next = lines[index + 1] ?? '';
    if (line.includes('|') && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(next) && next.includes('-')) {
      const header = splitTableRow(line);
      const aligns = splitTableRow(next).map((cell) =>
        cell.startsWith(':') && cell.endsWith(':')
          ? 'text-center'
          : cell.endsWith(':')
            ? 'text-right'
            : 'text-left',
      );
      index += 2;
      const rows: string[][] = [];
      while (
        index < lines.length &&
        (lines[index] ?? '').includes('|') &&
        (lines[index] ?? '').trim()
      ) {
        rows.push(splitTableRow(lines[index] ?? ''));
        index++;
      }
      const tableKey = key();
      blocks.push(
        <div key={tableKey} className="overflow-x-auto rounded-md border border-border">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted/60">
                {withContentKeys(header, (cell) => cell).map(({ key, item: cell }, cellIndex) => (
                  <th
                    key={key}
                    className={`border-b border-border px-2.5 py-1.5 font-medium ${aligns[cellIndex] ?? 'text-start'}`}
                  >
                    {renderInline(cell, `${tableKey}-h-${cellIndex}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {withContentKeys(rows, (row) => row.join('|')).map(
                ({ key: rowKey, item: row }, rowIndex) => (
                  <tr key={rowKey} className="border-b border-border/60 last:border-0">
                    {withContentKeys(header, (cell) => cell).map(({ key }, cellIndex) => (
                      <td
                        key={key}
                        className={`px-2.5 py-1.5 align-top ${aligns[cellIndex] ?? 'text-start'}`}
                      >
                        {renderInline(row[cellIndex] ?? '', `${tableKey}-${rowIndex}-${cellIndex}`)}
                      </td>
                    ))}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Blockquote.
    if (/^\s*>/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^\s*>/.test(lines[index] ?? '')) {
        quoteLines.push((lines[index] ?? '').replace(/^\s*>\s?/, ''));
        index++;
      }
      blocks.push(
        <blockquote
          key={key()}
          className="border-s-2 border-border ps-3 text-muted-foreground italic"
        >
          {renderLines(quoteLines.join('\n'), key())}
        </blockquote>,
      );
      continue;
    }

    // List (consecutive items, nested by indent).
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const items: ListItem[] = [];
      while (index < lines.length) {
        const itemMatch = (lines[index] ?? '').match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!itemMatch) break;
        items.push({
          indent: (itemMatch[1] ?? '').replace(/\t/g, '  ').length,
          ordered: /\d/.test(itemMatch[2] ?? ''),
          text: itemMatch[3] ?? '',
          children: [],
        });
        index++;
      }
      const [tree] = buildList(items, 0, items[0]?.indent ?? 0);
      blocks.push(<div key={key()}>{renderList(tree, key())}</div>);
      continue;
    }

    // Paragraph: until a blank line or another block starter.
    const paragraph: string[] = [line];
    index++;
    while (index < lines.length) {
      const candidate = lines[index] ?? '';
      if (
        !candidate.trim() ||
        /^```/.test(candidate) ||
        /^#{1,6}\s/.test(candidate) ||
        /^\s*>/.test(candidate) ||
        /^\s*([-*+]|\d+[.)])\s+/.test(candidate)
      ) {
        break;
      }
      paragraph.push(candidate);
      index++;
    }
    blocks.push(
      <p key={key()} className="leading-prose">
        {renderLines(paragraph.join('\n'), key())}
      </p>,
    );
  }

  return (
    <div data-prose className="flex min-w-0 flex-col gap-2.5 break-words">
      {blocks}
    </div>
  );
}

/**
 * Memoised per block: while streaming, appended tokens change only
 * the tail block, so earlier blocks keep their rendered output
 * instead of re-parsing the whole message per token (UX §10).
 * Only the tail block carries the streaming flag (unclosed fence,
 * code-block streaming chrome).
 */
const MemoMarkdownBlock = memo(MarkdownBlock);

export function Markdown({
  text,
  streaming = false,
}: {
  text: string;
  streaming?: boolean | undefined;
}) {
  const blocks = splitMarkdownBlocks(text);
  // Key each block by its start offset in the source: earlier blocks keep
  // their identity while streaming appends tokens, and the tail block's
  // start offset is stable as it grows, so it stays mounted across tokens
  // (a content key would remount it per token).
  let offset = 0;
  const keyedBlocks = blocks.map((block) => {
    const key = `md-block-${offset}`;
    offset += block.length;
    return { key, block };
  });
  return (
    <div dir="auto" className="bidi-plaintext flex min-w-0 flex-col gap-2.5 break-words">
      {keyedBlocks.map(({ key, block }, index) => (
        <MemoMarkdownBlock
          key={key}
          text={block}
          streaming={streaming && index === keyedBlocks.length - 1}
        />
      ))}
    </div>
  );
}
