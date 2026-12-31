import { canonicalizeXml } from './canonicalize-xml';
import { countXmlElements } from './count-xml-elements';
import { extractXmlText } from './extract-xml-text';
import type { XmlPartDiff, XmlPartsDiff } from './verification';

function wordDiff(before: string, after: string): { added: string[]; removed: string[] } {
  const beforeWords = new Set(before.split(' ').filter(Boolean));
  const afterWords = new Set(after.split(' ').filter(Boolean));
  return {
    added: [...afterWords].filter((word) => !beforeWords.has(word)).sort(),
    removed: [...beforeWords].filter((word) => !afterWords.has(word)).sort(),
  };
}

/**
 * Round-trip diff harness core: compare two docx part maps
 * (part name -> XML/text) semantically, part by part.
 */
export function diffXmlParts(
  before: Record<string, string>,
  after: Record<string, string>,
): XmlPartsDiff {
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const parts: XmlPartDiff[] = names.map((part) => {
    const beforeXml = before[part];
    const afterXml = after[part];
    if (beforeXml === undefined || afterXml === undefined) {
      return {
        part,
        status: beforeXml === undefined ? 'added' : 'removed',
        elementDelta: {},
        textAdded: afterXml === undefined ? [] : wordDiff('', extractXmlText(afterXml)).added,
        textRemoved: beforeXml === undefined ? [] : wordDiff(extractXmlText(beforeXml), '').removed,
      };
    }
    const canonicalBefore = canonicalizeXml(beforeXml);
    const canonicalAfter = canonicalizeXml(afterXml);
    if (canonicalBefore === canonicalAfter) {
      return { part, status: 'unchanged', elementDelta: {}, textAdded: [], textRemoved: [] };
    }
    const beforeCounts = countXmlElements(canonicalBefore);
    const afterCounts = countXmlElements(canonicalAfter);
    const elementDelta: Record<string, number> = {};
    for (const name of new Set([...Object.keys(beforeCounts), ...Object.keys(afterCounts)])) {
      const delta = (afterCounts[name] ?? 0) - (beforeCounts[name] ?? 0);
      if (delta !== 0) elementDelta[name] = delta;
    }
    const text = wordDiff(extractXmlText(canonicalBefore), extractXmlText(canonicalAfter));
    return {
      part,
      status: 'changed',
      elementDelta,
      textAdded: text.added,
      textRemoved: text.removed,
    };
  });
  const unchanged = parts.filter((part) => part.status === 'unchanged').length;
  return {
    identical: unchanged === parts.length,
    similarity: parts.length === 0 ? 1 : unchanged / parts.length,
    parts,
    changedParts: parts.filter((part) => part.status !== 'unchanged').map((part) => part.part),
  };
}
