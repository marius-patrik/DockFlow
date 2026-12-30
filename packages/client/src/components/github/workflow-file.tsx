export interface WorkflowDraft {
  path: string;
  yaml: string;
  sha?: string | undefined;
  isNew: boolean;
}
