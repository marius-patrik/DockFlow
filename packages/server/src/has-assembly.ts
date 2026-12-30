import type { CadDesign } from '@dockflow/plugin-cad/functions/cad-types';

export const hasAssembly = (document: CadDesign) => (document.components?.length ?? 0) > 0;
