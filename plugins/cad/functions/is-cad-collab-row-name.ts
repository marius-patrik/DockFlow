import { CAD_COLLAB_PREFIX } from './collaboration';

export const isCadCollabRowName = (name: string) => name.startsWith(CAD_COLLAB_PREFIX);
