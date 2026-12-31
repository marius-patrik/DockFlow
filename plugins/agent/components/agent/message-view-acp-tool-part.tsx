import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { getAgentHost } from '../agent-host/get-agent-host';
import { AcpContentBlock } from './message-view-acp-content-block';
import { acpToolStatus } from './message-view-acp-tool-status';
import { asRecord } from './message-view-as-record';
import { asString } from './message-view-as-string';

export function AcpToolPart({ tool }: { tool: Record<string, unknown> }) {
  const ToolCall = getAgentHost().hairline.toolCall;
  const content = Array.isArray(tool.content) ? tool.content.map(asRecord) : [];
  const locations = Array.isArray(tool.locations) ? tool.locations.map(asRecord) : [];
  const status = acpToolStatus(tool.status);
  return (
    <ToolCall
      name={asString(tool.kind) ?? 'tool'}
      title={asString(tool.title) ?? asString(tool.kind) ?? 'Tool call'}
      status={status}
      input={tool.rawInput}
      errorText={status === 'error' ? asString(tool.error) : undefined}
      defaultOpen={content.length > 0}
      renderOutput={
        content.length > 0 || locations.length > 0
          ? () => (
              <div className="flex flex-col gap-2">
                {withContentKeys(
                  locations,
                  (location) => `${asString(location.path) ?? ''}:${String(location.line ?? '')}`,
                ).map(({ key, item: location }) => (
                  <span key={key} className="font-mono text-caption text-muted-foreground">
                    {asString(location.path) ?? ''}
                    {typeof location.line === 'number' ? `:${location.line}` : ''}
                  </span>
                ))}
                {withContentKeys(content, (block) => JSON.stringify(block)).map(
                  ({ key, item: block }) => (
                    <AcpContentBlock key={key} block={block} />
                  ),
                )}
              </div>
            )
          : undefined
      }
      output={content.length > 0 ? content : tool.rawOutput}
    />
  );
}
