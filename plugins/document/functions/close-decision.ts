/** Close with unsaved changes prompts Save / Don't Save / Cancel. */
export function closeDecision(dirty: boolean): 'close' | 'prompt' {
  return dirty ? 'prompt' : 'close';
}
