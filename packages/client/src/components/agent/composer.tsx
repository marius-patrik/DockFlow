import type { ReactNode } from 'react';
import type { ComposerStatus } from '@/components/hairline/prompt-composer';
import type { AgentAttachment } from '@/lib/agent-attachments/agent-attachment-types';
import type { useAttachments } from './use-attachments';

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export type Attachment = AgentAttachment;

export interface AgentComposerProps {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onStop?: () => void;
  status?: ComposerStatus;
  placeholder?: string;
  disabled?: boolean;
  disabledReason?: ReactNode;
  attachments?: ReturnType<typeof useAttachments>;
  toolbar?: ReactNode;
  autoFocus?: boolean;
}
