import type { ReactNode } from 'react';
import { CodeBlock } from '@/components/hairline/code-block';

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
  let match: RegExpExecArray | null;
  let index = 0;
  // biome-ignore lint/suspicious/noAssignInExpressions: standard regex scan
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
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
          className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] break-words"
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
            className="my-1 max-h-80 max-w-full rounded-md border border-border object-contain"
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
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/** Inline rendering with hard line breaks preserved. */
function renderLines(text: string, keyPrefix: string): ReactNode[] {
  const lines = text.split('\n');
  return lines.flatMap((line, index) => [
    // biome-ignore lint/suspicious/noArrayIndexKey: static render of parsed text
    ...(index > 0 ? [<br key={`${keyPrefix}-br-${index}`} />] : []),
    ...renderInline(line, `${keyPrefix}-${index}`),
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
      className={`flex flex-col gap-1 pl-5 ${ordered ? 'list-decimal' : 'list-disc'} marker:text-muted-foreground`}
    >
      {items.map((item, index) => {
        const task = item.text.match(/^\[([ xX])\]\s+(.*)$/);
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: static render of parsed text
          <li key={`${keyPrefix}-${index}`} className="leading-relaxed">
            {task ? (
              <span className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={task[1]?.toLowerCase() === 'x'}
                  disabled
                  className="mt-1 shrink-0"
                />
                <span
                  className={
                    task[1]?.toLowerCase() === 'x' ? 'text-muted-foreground line-through' : ''
                  }
                >
                  {renderInline(task[2] ?? '', `${keyPrefix}-${index}`)}
                </span>
              </span>
            ) : (
              renderInline(item.text, `${keyPrefix}-${index}`)
            )}
            {item.children.length > 0 ? (
              <div className="mt-1">{renderList(item.children, `${keyPrefix}-${index}`)}</div>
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

export function Markdown({
  text,
  streaming = false,
}: {
  text: string;
  streaming?: boolean | undefined;
}) {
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
      blocks.push(
        <CodeBlock
          key={key()}
          code={codeLines.join('\n')}
          language={fence[1] || undefined}
          streaming={streaming}
          collapseAfter={24}
          className="my-1"
          data-chat-code-block=""
        />,
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = (heading[1] ?? '#').length;
      const Tag = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      blocks.push(
        <Tag key={key()} className={`${HEADING_CLASSES[level - 1]} mt-2 first:mt-0`}>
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
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="bg-muted/60">
                {header.map((cell, cellIndex) => (
                  <th
                    // biome-ignore lint/suspicious/noArrayIndexKey: static render of parsed text
                    key={cellIndex}
                    className={`border-b border-border px-2.5 py-1.5 font-medium ${aligns[cellIndex] ?? 'text-left'}`}
                  >
                    {renderInline(cell, `${tableKey}-h-${cellIndex}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static render of parsed text
                <tr key={rowIndex} className="border-b border-border/60 last:border-0">
                  {header.map((_, cellIndex) => (
                    <td
                      // biome-ignore lint/suspicious/noArrayIndexKey: static render of parsed text
                      key={cellIndex}
                      className={`px-2.5 py-1.5 align-top ${aligns[cellIndex] ?? 'text-left'}`}
                    >
                      {renderInline(row[cellIndex] ?? '', `${tableKey}-${rowIndex}-${cellIndex}`)}
                    </td>
                  ))}
                </tr>
              ))}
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
          className="border-l-2 border-border pl-3 text-muted-foreground italic"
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
      <p key={key()} className="leading-relaxed">
        {renderLines(paragraph.join('\n'), key())}
      </p>,
    );
  }

  return <div className="flex min-w-0 flex-col gap-2.5 break-words">{blocks}</div>;
}
