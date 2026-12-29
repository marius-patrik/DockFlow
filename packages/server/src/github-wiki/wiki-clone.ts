export interface WikiClone {
  dir: string;
  branch: string;
  initialized: boolean;
  cloneError: string | null;
}
