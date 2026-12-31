import { type AccessError, ERROR_RULES } from './video-access';

export function mapAccessError(raw: string): AccessError {
  const text = (raw ?? '').slice(0, 2000);
  const rule = ERROR_RULES.find((r) => r.test.test(text));
  if (rule) return { code: rule.code, message: rule.message, actions: [...rule.actions] };
  return {
    code: 'unknown',
    message: 'The stream could not be opened.',
    actions: ['retry', 'edit-url'],
  };
}
