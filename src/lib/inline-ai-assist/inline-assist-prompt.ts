import type { InlineAiAssistAction } from './inline-ai-assist-types';

const INSTRUCTIONS: Record<InlineAiAssistAction, string> = {
  improve:
    'Rewrite the text so it is clearer and better written. Keep the meaning, facts, language and roughly the length.',
  shorten:
    'Rewrite the text more concisely. Keep every fact and the same language; cut filler, not content.',
  expand:
    'Expand the text with helpful detail and structure. Keep the meaning, facts and language; invent no new facts.',
};

/**
 * Prompt for one inline-assist run (UX §18). The reply contract is
 * the replacement text only — no preamble, no quotes, no markdown
 * fences — so Accept can drop it into the field verbatim.
 */
export function inlineAssistPrompt(action: InlineAiAssistAction, text: string): string {
  return [
    INSTRUCTIONS[action],
    'Reply with the replacement text only: no preamble, no explanation, no surrounding quotes, no code fences.',
    '',
    text,
  ].join('\n');
}
