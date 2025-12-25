import { promises as fs } from 'fs';
import pdf from 'pdf-parse';
import mammoth from 'mammoth';

export async function extractText(filePath: string, mimeType?: string) {
  const buf = await fs.readFile(filePath);
  if (mimeType === 'application/pdf' || filePath.toLowerCase().endsWith('.pdf')) {
    const data = await pdf(buf);
    return data.text;
  }
  if (
    mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    filePath.toLowerCase().endsWith('.docx')
  ) {
    const res = await mammoth.extractRawText({ buffer: buf });
    return res.value;
  }
  return buf.toString('utf-8');
}
