import { GLOSSARY, type ProofingLanguage } from './review-session';

export function translateGlossary(
  text: string,
  from: ProofingLanguage,
  to: ProofingLanguage,
): { text: string; translated: number; unknown: string[] } {
  if (from === to || to === 'und') return { text, translated: 0, unknown: [] };
  const reverse = new Map<string, string>();
  if (from !== 'en' && from !== 'und')
    for (const [en, targets] of Object.entries(GLOSSARY))
      if (targets[from]) reverse.set(targets[from].toLocaleLowerCase(), en);
  let translated = 0;
  const unknown: string[] = [];
  const out = text.replace(/[\p{L}]+/gu, (word) => {
    const lower = word.toLocaleLowerCase();
    const en = from === 'en' || from === 'und' ? lower : reverse.get(lower);
    const hit = en ? (to === 'en' ? en : GLOSSARY[en]?.[to]) : undefined;
    if (!hit) {
      unknown.push(word);
      return word;
    }
    translated += 1;
    return word[0] === word[0]?.toLocaleUpperCase()
      ? hit[0]!.toLocaleUpperCase() + hit.slice(1)
      : hit;
  });
  return { text: out, translated, unknown: [...new Set(unknown)] };
}
