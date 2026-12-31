import { toast } from '@dockflow/lib/components/ui/toast';
import { PERSISTED_ATTACHMENT_MAX_CHARS } from '@dockflow/plugin-agent/functions/agent-attachments/agent-attachment-types';
import { readPersistedAttachments } from '@dockflow/plugin-agent/functions/agent-attachments/read-persisted-attachments';
import { writePersistedAttachments } from '@dockflow/plugin-agent/functions/agent-attachments/write-persisted-attachments';
import type { FileUIPart } from 'ai';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Attachment, MAX_ATTACHMENT_BYTES } from './composer';

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

/** Attachment state for the composer: 10 MB cap, data-URL file parts. */
export function useAttachments(draftId?: string) {
  const { t } = useTranslation();
  const [attachments, setAttachments] = useState<Attachment[]>(() =>
    draftId ? readPersistedAttachments(draftId) : [],
  );
  // Persist beside the draft text so panel close / reload restores
  // attachments too; send/clear writes the empty list through, so a
  // sent file can never resurrect. Oversize sets parse down to the
  // persistence cap in storage and stay session-only in memory.
  const firstPersist = useRef(true);
  useEffect(() => {
    if (!draftId) return;
    if (firstPersist.current) {
      firstPersist.current = false;
      return;
    }
    writePersistedAttachments(draftId, attachments);
  }, [attachments, draftId]);

  const addFiles = async (files: File[]) => {
    for (const file of files) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        toast.add({
          title: `${file.name} is too large`,
          description: 'Attachments are capped at 10 MB.',
        });
        continue;
      }
      try {
        const url = await readAsDataUrl(file);
        if (draftId && url.length > PERSISTED_ATTACHMENT_MAX_CHARS) {
          toast.add({
            title: t('panelUx.attachmentSessionOnly', { name: file.name }),
            description: t('panelUx.attachmentSessionOnlyDescription'),
          });
        }
        setAttachments((current) => [
          ...current,
          {
            name: file.name,
            mediaType: file.type || 'application/octet-stream',
            url,
            size: file.size,
          },
        ]);
      } catch (error) {
        toast.add({
          title: `Could not attach ${file.name}`,
          description: error instanceof Error ? error.message : undefined,
        });
      }
    }
  };

  return {
    attachments,
    addFiles: (files: File[]) => void addFiles(files),
    remove: (index: number) =>
      setAttachments((current) => current.filter((_, entry) => entry !== index)),
    clear: () => setAttachments([]),
    setFromParts: (parts: Array<Record<string, unknown>>) =>
      setAttachments(
        parts
          .filter((part) => part.type === 'file' && typeof part.url === 'string' && part.url)
          .map((part) => ({
            name: typeof part.filename === 'string' ? part.filename : 'attachment',
            mediaType:
              typeof part.mediaType === 'string' ? part.mediaType : 'application/octet-stream',
            url: part.url as string,
            size: 0,
          })),
      ),
    fileParts: attachments.map(
      (attachment): FileUIPart => ({
        type: 'file',
        mediaType: attachment.mediaType,
        filename: attachment.name,
        url: attachment.url,
      }),
    ),
  };
}
