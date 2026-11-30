// Insert, replace and remove a marked block inside a text file. User text outside the markers is never changed.

export function upsertBlock(text: string, body: string, start: string, end: string): string {
  const block = `${start}\n${body.endsWith('\n') ? body : body + '\n'}${end}\n`;
  const i = text.indexOf(start);
  const j = i >= 0 ? text.indexOf(end, i) : -1;
  if (i >= 0 && j >= 0) {
    const lineEnd = text.indexOf('\n', j);
    const tail = lineEnd >= 0 ? text.slice(lineEnd + 1) : '';
    return text.slice(0, i) + block + tail;
  }
  if (text.length === 0) return block;
  // One blank line separates our block from user text. removeBlock drops it again.
  const sep = text.endsWith('\n') ? '\n' : '\n\n';
  return text + sep + block;
}

export function removeBlock(text: string, start: string, end: string): { text: string; found: boolean } {
  const i = text.indexOf(start);
  const j = i >= 0 ? text.indexOf(end, i) : -1;
  if (i < 0 || j < 0) return { text, found: false };
  const lineEnd = text.indexOf('\n', j);
  const tail = lineEnd >= 0 ? text.slice(lineEnd + 1) : '';
  let before = text.slice(0, i);
  if (before.endsWith('\n\n')) before = before.slice(0, -1); // undo the separator we added
  return { text: before + tail, found: true };
}

export function hasBlock(text: string, start: string, end: string): boolean {
  const i = text.indexOf(start);
  return i >= 0 && text.indexOf(end, i) >= 0;
}
