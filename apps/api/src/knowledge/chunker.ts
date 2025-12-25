export function chunkText(text: string, size = 1000, overlap = 150) {
  const chunks: { content: string; index: number }[] = [];
  let cursor = 0;
  let idx = 0;
  const cleaned = text.replace(/\r\n/g, '\n');
  while (cursor < cleaned.length) {
    const slice = cleaned.slice(cursor, cursor + size);
    chunks.push({ content: slice.trim(), index: idx });
    idx += 1;
    cursor += size - overlap;
  }
  return chunks;
}
