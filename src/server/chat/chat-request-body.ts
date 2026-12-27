import type { UIMessage } from 'ai';

export interface ChatRequestBody {
  messages: UIMessage[];
  model?: string;
  system?: string;
  temperature?: number;
  conversationId?: number;
}
