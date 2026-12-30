import { Bot, MessageSquare, Sparkles, SquarePen } from '@dockflow/lib/components/AnimatedIcon';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@dockflow/lib/components/ui/empty';
import { personalityDay } from '@dockflow/lib/microcopy/personality-day';
import { personalityLineKey } from '@dockflow/lib/microcopy/personality-line-key';
import { useTranslation } from 'react-i18next';
import { GatewayAlert, type GatewayModels } from './agent-view';
import type { AcpAgent, Conversation } from './api';

export interface AgentEmptyStateProps {
  agents: AcpAgent[];
  assistantConversation: Conversation | null;
  assistantAvailable: boolean;
  assistantPending: boolean;
  sidebarOpen: boolean;
  gateway: GatewayModels | undefined;
  onCreate: (kind: Conversation['kind'], agent?: AcpAgent) => void;
  onSelect: (conversation: Conversation) => void;
}

/** No conversation selected: gateway status + where to start. */
export function AgentEmptyState(props: AgentEmptyStateProps) {
  const { t } = useTranslation();
  const {
    agents,
    assistantConversation,
    assistantAvailable,
    assistantPending,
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
            <EmptyTitle>{t('agent')}</EmptyTitle>
            <EmptyDescription>
              Model agents through the gateway, ACP coding agents in the project root, and Assistant
              — pick where to start.
            </EmptyDescription>
            <EmptyDescription>{t(personalityLineKey('chat', personalityDay()))}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" onClick={() => void createConversation('agent')}>
                <SquarePen /> {t('newAgent')}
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
                disabled={!assistantConversation}
                onClick={() => assistantConversation && select(assistantConversation)}
              >
                <Sparkles /> Assistant
              </Button>
            </div>
            {!sidebarOpen && !assistantAvailable && !assistantPending ? (
              <p className="text-xs text-muted-foreground">{t('assistantUnavailable')}</p>
            ) : null}
          </EmptyContent>
        </Empty>
      </div>
    </div>
  );
}
