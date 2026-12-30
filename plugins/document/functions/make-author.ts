import type { AuthorIdentity } from './collaboration';
import { authorColour } from './collaboration-author-colour';

export function makeAuthor(id: string, name: string): AuthorIdentity {
  return { id, name: name.trim() || 'Anonymous', colour: authorColour(id) };
}
