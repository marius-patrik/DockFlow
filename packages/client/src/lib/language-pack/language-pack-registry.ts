export const LANGUAGE_PACK_REGISTRY_KEY = 'dockflow-language-packs';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
export { installLanguagePack } from './install-language-pack';
export { installedPackLanguages } from './installed-pack-languages';
export { loadLanguagePacks } from './load-language-packs';
