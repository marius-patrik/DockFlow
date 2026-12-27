import { IGNORED_NAMES } from './files-constants';

export const isIgnoredName = (name: string) => IGNORED_NAMES.has(name) || name.startsWith('.venv');
