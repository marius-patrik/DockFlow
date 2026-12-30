import type { CadCamPostId } from '../cad-types';

export interface CamPostOptions {
  postId?: CadCamPostId | undefined;
  programNumber?: number | undefined;
  comments?: boolean | undefined;
  toolChange?: 'auto' | 'manual' | 'none' | undefined;
  coolant?: boolean | undefined;
}
