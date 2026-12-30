import type { CadVersionInfo } from '../cad-types';
import { SOURCES } from './versioning';

export function normalizeCadVersionInfo(raw: unknown): CadVersionInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<CadVersionInfo>;
  if (!Number.isInteger(value.designId) || (value.designId ?? 0) <= 0) return null;
  if (!Number.isInteger(value.version) || (value.version ?? 0) <= 0) return null;
  return {
    designId: value.designId as number,
    version: value.version as number,
    branch: typeof value.branch === 'string' && value.branch ? value.branch.slice(0, 80) : 'main',
    authorId: typeof value.authorId === 'string' ? value.authorId.slice(0, 120) : '',
    authorName: typeof value.authorName === 'string' ? value.authorName.slice(0, 120) : '',
    comment: typeof value.comment === 'string' ? value.comment.slice(0, 500) : '',
    milestone: value.milestone === true,
    source: SOURCES.includes(value.source as (typeof SOURCES)[number])
      ? (value.source as CadVersionInfo['source'])
      : 'save',
    createdAt: typeof value.createdAt === 'string' ? value.createdAt.slice(0, 64) : '',
    contentHash: typeof value.contentHash === 'string' ? value.contentHash.slice(0, 64) : '',
  };
}
