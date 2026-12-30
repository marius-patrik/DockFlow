import type { AttachmentStorage } from './persisted-attachments-storage';

export function defaultStorage(): AttachmentStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Accessing localStorage itself throws in some private/sandboxed contexts.
    return null;
  }
}
