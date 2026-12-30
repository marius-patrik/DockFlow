/** KiCad page setup type shared by board/schematic models. */

interface TitleBlockFields {
  title: string;
  date: string;
  revision: string;
  company: string;
  comments: string[];
}

export interface PageSetup {
  paper: string;
  portrait: boolean;
  marginsMm: number;
  titleBlock: TitleBlockFields;
}
