import { useTranslation } from 'react-i18next';
import { Bot, MessageSquare, Sparkles, SquarePen } from '@/components/AnimatedIcon';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import type { AcpAgent, Conversation } from './api';
import { GatewayAlert, type GatewayModels } from './chat-view';

export interface ChatEmptyStateProps {
  agents: AcpAgent[];
  percyConversation: Conversation | null;
  percyAvailable: boolean;
  percyPending: boolean;
  sidebarOpen: boolean;
  gateway: GatewayModels | undefined;
  onCreate: (kind: Conversation['kind'], agent?: AcpAgent) => void;
  onSelect: (conversation: Conversation) => void;
}

/** No conversation selected: gateway status + where to start. */
export function ChatEmptyState(props: ChatEmptyStateProps) {
  const { t } = useTranslation();
  const {
    agents,
    percyConversation,
    percyAvailable,
    percyPending,
    sidebarOpen,
    gateway,
    onCreate: createConversation,
    onSelect: select,
  } = props;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <GatewayAlert gateway={gateway} />
        <Empty className="py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessageSquare />
            </EmptyMedia>
            <EmptyTitle>{t('chat')}</EmptyTitle>
            <EmptyDescription>
              Model chats through the gateway, ACP coding agents in the project root, and Percy —
              pick where to start.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" onClick={() => void createConversation('chat')}>
                <SquarePen /> {t('newChat')}
              </Button>
              {agents.map((agent) => (
                <Button
                  key={agent.id}
                  size="sm"
                  variant="outline"
                  onClick={() => void createConversation('acp', agent)}
                >
                  <Bot /> {agent.label}
                </Button>
              ))}
              <Button
                size="sm"
                variant="outline"
                disabled={!percyConversation}
                onClick={() => percyConversation && select(percyConversation)}
              >
                <Sparkles /> Percy
              </Button>
            </div>
            {!sidebarOpen && !percyAvailable && !percyPending ? (
              <p className="text-xs text-muted-foreground">{t('percyUnavailable')}</p>
            ) : null}
          </EmptyContent>
        </Empty>
      </div>
    </div>
  );
}
