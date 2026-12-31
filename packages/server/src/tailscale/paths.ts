export const ROOT = process.cwd();

export interface TailscaleBinary {
  cli: string;
  daemon: string | null;
  mode: 'managed' | 'system';
}
