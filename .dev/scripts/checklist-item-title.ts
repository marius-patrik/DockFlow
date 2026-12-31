export function checklistItemTitle(text: string): string {
  let title = (text.replace(/\s*<!-- req:[a-z0-9-]+ -->/g, '').split(' — ')[0] ?? '')
    .replace(/^\*\*P\d\*\* /, '')
    .trim();
  let previous: string;
  do {
    previous = title;
    title = title.replace(/\s*\((?:slice|partial|settings batch|see |§)[^)]*\)\s*$/i, '').trim();
  } while (title !== previous);
  return title.toLowerCase().replace(/\s+/g, ' ');
}
