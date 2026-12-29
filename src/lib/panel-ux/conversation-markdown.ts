export interface ExportableMessage {
  role: string;
  parts: unknown;
  createdAt?: string;
}

function partText(parts: unknown): string {
  const list = Array.isArray(parts) ? parts : [parts];
  return list
    .map((part) => {
      if (typeof part === 'string') return part;
      if (!part || typeof part !== 'object') return '';
      const record = part as Record<string, unknown>;
      if (typeof record.text === 'string') return record.text;
      if (record.type === 'file' && typeof record.filename === 'string')
        return `[Attachment: ${record.filename}]`;
      if (record.type === 'acp-permission') {
        const decision =
          record.decision && typeof record.decision === 'object'
            ? (record.decision as Record<string, unknown>)
            : {};
        const title = typeof decision.title === 'string' ? decision.title : 'Tool call';
        const choice =
          decision.cancelled === true
            ? 'Cancelled'
            : typeof decision.choice === 'string'
              ? decision.choice
              : 'Selected';
        const scope = typeof decision.scope === 'string' ? decision.scope : 'unknown';
        const at = typeof decision.decidedAt === 'string' ? ` · ${decision.decidedAt}` : '';
        return `[Permission: ${title} — ${choice} (${scope})${at}]`;
      }
      if (record.type === 'data-usage') {
        const data =
          record.data && typeof record.data === 'object'
            ? (record.data as Record<string, unknown>)
            : {};
        const usage =
          data.usage && typeof data.usage === 'object'
            ? (data.usage as Record<string, unknown>)
            : {};
        const bits = [
          typeof data.model === 'string' ? data.model : '',
          typeof usage.inputTokens === 'number' ? `${usage.inputTokens} in` : '',
          typeof usage.outputTokens === 'number' ? `${usage.outputTokens} out` : '',
          typeof data.cost === 'number' ? `$${data.cost}` : '',
        ].filter(Boolean);
        return bits.length > 0 ? `[Usage: ${bits.join(' · ')}]` : '';
      }
      return '';
    })
    .filter(Boolean)
    .join('\n\n');
}

function roleLabel(role: string): string {
  if (role === 'user') return 'You';
  if (role === 'assistant') return 'Assistant';
  return role.charAt(0).toUpperCase() + role.slice(1);
}

/** Markdown transcript for conversation export (TODO row 63). */
export function conversationMarkdown(title: string, messages: ExportableMessage[]): string {
  const sections = messages
    .map((message) => ({ message, text: partText(message.parts).trim() }))
    .filter(({ text }) => text)
    .map(
      ({ message, text }) =>
        `## ${roleLabel(message.role)}${message.createdAt ? ` · ${message.createdAt}` : ''}\n\n${text}`,
    );
  return `# ${title.trim() || 'Conversation'}\n\n${sections.join('\n\n')}${sections.length ? '\n' : ''}`;
}

export function conversationExportFilename(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${slug || 'conversation'}.md`;
}
