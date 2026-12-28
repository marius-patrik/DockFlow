import path from 'node:path';
import { WORKSPACE_ROOT } from '../workspace-path';

export const WIKI_ROOT = path.join(WORKSPACE_ROOT, 'data', 'github-wiki');
export const MAX_PAGE_BYTES = 1024 * 1024;
export const MAX_PAGES = 2000;
