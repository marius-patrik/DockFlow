import type { ProtectSettings } from './review';

export interface EditableRange {
  from: number;
  to: number;
  /** User names, `group:<name>` group exceptions, or `*` for everyone.
   * An empty list is also everyone (Word's default exception). */
  principals: string[];
}

export interface RestrictEditingSettings extends Omit<ProtectSettings, 'editableRanges'> {
  editableRanges: EditableRange[];
  /** Authors locked out of editing entirely (range locking). */
  blockedAuthors: string[];
}

export interface RestrictEditingIssue {
  code: string;
  message: string;
  index?: number;
}

export type RestrictAction = 'edit' | 'comment' | 'revise' | 'fill-form' | 'format';

export const RANGE_ACTIONS: readonly RestrictAction[] = ['edit', 'comment', 'revise', 'format'];
