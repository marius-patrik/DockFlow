import { DiffContent } from './diff-content';
import { JsonDetails } from './json-details';
import { Markdown } from './markdown';
import { asRecord } from './message-view-as-record';
import { asString } from './message-view-as-string';

export function AcpContentBlock({ block }: { block: Record<string, unknown> }) {
  if (block.type === 'diff') {
    return (
      <DiffContent
        path={asString(block.path) ?? 'file'}
        oldText={typeof block.oldText === 'string' ? block.oldText : ''}
        newText={typeof block.newText === 'string' ? block.newText : ''}
      />
    );
  }
  if (block.type === 'content') {
    const content = asRecord(block.content);
    if (content.type === 'text' && typeof content.text === 'string') {
      return <Markdown text={content.text} />;
    }
    return <JsonDetails label="Content" value={content} />;
  }
  if (block.type === 'terminal') {
    return (
      <p className="text-xs text-muted-foreground">
        Terminal {asString(block.terminalId) ?? ''} (output shown by the agent)
      </p>
    );
  }
  return <JsonDetails label={`Content (${String(block.type ?? 'unknown')})`} value={block} />;
}
