import { CharacterCount } from '@tiptap/extension-character-count';
import { Highlight } from '@tiptap/extension-highlight';
import { TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { TextAlign } from '@tiptap/extension-text-align';
import { Typography } from '@tiptap/extension-typography';
import { StarterKit } from '@tiptap/starter-kit';
import { BookmarkNode } from './bookmark-extension';
import { DocumentChartNode } from './chart-extension';
import { ContentControlNode, ContentControlProtectionExtension } from './content-control-extension';
import { FindHighlightExtension } from './DocumentFindBar';
import { EditingHighlightExtension } from './document-editing';
import { DocumentDrawingNode } from './drawing-extension';
import { EquationNode } from './equation-extension';
import { FieldNode } from './field-extension';
import { DocumentLink } from './link-extension';
import { PictureImage } from './picture-extension';
import { REFERENCE_NODES } from './references-extension';
import { CommentMark, RevisionMark } from './review-extension';
import { SectionBreakNode } from './section-break-extension';
import { DocumentShapeNode } from './shape-extension';
import { DocumentSmartArtNode } from './smartart-extension';
import { ArrangeTable } from './table-extension';
import { DocumentTextBoxNode } from './text-object-extension';
import {
  AllCaps,
  CharacterFormatMark,
  CharacterStyleMark,
  DoubleStrike,
  FormattingMarksExtension,
  HiddenText,
  ListFormatExtension,
  ParagraphFormatExtension,
  SmallCaps,
  StyleInstancesExtension,
  SubscriptMark,
  SuperscriptMark,
  TextColour,
} from './wysiwyg-extensions';

/** Extracted from WysiwygEditor (god-file split); behaviour unchanged. */
export function wysiwygEditorExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      // DocumentLink below adds the ScreenTip title attribute.
      link: false,
    }),
    DocumentLink.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
    BookmarkNode,
    EquationNode,
    FieldNode,
    ContentControlNode,
    ContentControlProtectionExtension,
    SectionBreakNode,
    CommentMark,
    RevisionMark,
    ...REFERENCE_NODES,
    Highlight.configure({ multicolor: true }),
    DoubleStrike,
    SubscriptMark,
    SuperscriptMark,
    TextColour,
    CharacterStyleMark,
    CharacterFormatMark,
    AllCaps,
    SmallCaps,
    HiddenText,
    ParagraphFormatExtension,
    FormattingMarksExtension,
    StyleInstancesExtension,
    FindHighlightExtension,
    EditingHighlightExtension,
    ListFormatExtension,
    PictureImage.configure({ allowBase64: true }),
    DocumentShapeNode,
    DocumentDrawingNode,
    DocumentSmartArtNode,
    DocumentChartNode,
    DocumentTextBoxNode,
    ArrangeTable.configure({ resizable: true }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Typography,
    CharacterCount,
  ];
}
