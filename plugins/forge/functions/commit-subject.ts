export const commitSubject = (message: string): string =>
  message.split('\n')[0]?.trim() || '(no commit message)';
