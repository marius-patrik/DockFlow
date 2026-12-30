export function checklistItemTitle(text: string): string {
  let title = (text.split(' — ')[0] ?? '').replace(/^\*\*P\d\*\* /, '').trim();
  let previous: string;
  do {
    previous = title;
    title = title.replace(/\s*\((?:slice|partial|settings batch|see |§)[^)]*\)\s*$/i, '').trim();
  } while (title !== previous);
  return title.toLowerCase().replace(/\s+/g, ' ');
}
