import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
} from 'pdf-lib';

export async function fillPdfForm(
  bytes: Uint8Array,
  values: Record<string, string>,
  flatten = false,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const form = doc.getForm();
  for (const [name, value] of Object.entries(values)) {
    const field = form.getFieldMaybe(name);
    if (!field) continue;
    if (field instanceof PDFTextField) field.setText(value);
    else if (field instanceof PDFCheckBox) {
      if (value === 'true') field.check();
      else field.uncheck();
    } else if (field instanceof PDFRadioGroup) {
      if (value) field.select(value);
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      if (value) field.select(value);
    }
  }
  if (flatten) form.flatten();
  return doc.save();
}
