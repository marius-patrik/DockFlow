import { parseMentions } from './parse-mentions';
import { now } from './sheet-review-now';
import { uid } from './sheet-review-uid';

export const message = (author: string, text: string) => ({
  id: uid('msg'),
  author,
  text,
  createdAt: now(),
  mentions: parseMentions(text),
});
