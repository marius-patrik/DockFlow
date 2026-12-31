import { nameWords } from '@dockflow/lib/layout-edit-forms-name-words';

export function hasTabWord(name: string): boolean {
  return nameWords(name).some((word) => word === 'tab' || word === 'tabs' || word === 'tabbar');
}
