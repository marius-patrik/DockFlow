import type { Raw } from './project-settings';
import { isRecord } from './project-settings-is-record';

export const record = (value: unknown): Raw => (isRecord(value) ? value : {});
