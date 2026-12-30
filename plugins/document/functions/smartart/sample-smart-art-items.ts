import { smartArtLayout } from './smart-art-layout';
import { SAMPLE_ICONS, type SmartArtCategory, type SmartArtItem } from './smartart-model';

export function sampleSmartArtItems(layoutId: string): SmartArtItem[] {
  const category = smartArtLayout(layoutId).category;
  const texts: Record<SmartArtCategory, [string, number][]> = {
    list: [
      ['First item', 0],
      ['Second item', 0],
      ['Third item', 0],
    ],
    process: [
      ['Plan', 0],
      ['Build', 0],
      ['Review', 0],
      ['Ship', 0],
    ],
    cycle: [
      ['Plan', 0],
      ['Do', 0],
      ['Check', 0],
      ['Act', 0],
    ],
    hierarchy: [
      ['Director', 0],
      ['Manager', 1],
      ['Manager', 1],
      ['Team', 2],
      ['Team', 2],
    ],
    relationship: [
      ['Core', 0],
      ['People', 0],
      ['Process', 0],
      ['Tools', 0],
      ['Data', 0],
    ],
    matrix: [
      ['Strengths', 0],
      ['Weaknesses', 0],
      ['Opportunities', 0],
      ['Threats', 0],
    ],
    pyramid: [
      ['Vision', 0],
      ['Strategy', 0],
      ['Tactics', 0],
      ['Tasks', 0],
    ],
    picture: [
      ['Discover', 0],
      ['Design', 0],
      ['Deliver', 0],
    ],
  };
  return texts[category].map(([text, level], index) => ({
    id: `item-${index + 1}`,
    text,
    level,
    iconId: SAMPLE_ICONS[index % SAMPLE_ICONS.length] ?? '',
  }));
}
