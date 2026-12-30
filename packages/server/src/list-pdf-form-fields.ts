import type { PdfFormField } from '@dockflow/client/lib/document-types';
import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
} from 'pdf-lib';

export async function listPdfFormFields(bytes: Uint8Array): Promise<PdfFormField[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const fields: PdfFormField[] = [];
  for (const field of doc.getForm().getFields()) {
    const base = { name: field.getName(), readOnly: field.isReadOnly() };
    if (field instanceof PDFTextField) {
      fields.push({ ...base, type: 'text', value: field.getText() ?? '' });
    } else if (field instanceof PDFCheckBox) {
      fields.push({ ...base, type: 'checkbox', value: field.isChecked() ? 'true' : 'false' });
    } else if (field instanceof PDFRadioGroup) {
      fields.push({
        ...base,
        type: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
      });
    } else if (field instanceof PDFDropdown) {
      fields.push({
        ...base,
        type: 'dropdown',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      });
    } else if (field instanceof PDFOptionList) {
      fields.push({
        ...base,
        type: 'option-list',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      });
    } else {
      fields.push({ ...base, type: 'other', value: '' });
    }
  }
  return fields;
}
