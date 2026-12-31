export const emojiList = (pairs: Array<[string, string]>) =>
  pairs.map(([char, name]) => ({ char, name }));
