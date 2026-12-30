export interface DrcOptions {
  severities?: Record<string, 'error' | 'warning' | 'ignore'> | undefined;
  exclusions?:
    | Array<{ rule: string; message?: string | undefined; comment?: string | undefined }>
    | undefined;
}
