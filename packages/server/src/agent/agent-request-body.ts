import type { UIMessage } from 'ai';

export interface AgentRequestBody {
  messages: UIMessage[];
  model?: string;
  system?: string;
  temperature?: number;
  conversationId?: number;
}
