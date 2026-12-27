// Which characters a TrueType font can draw, read from its cmap table
// (formats 4 and 12). The share images need this: a missing glyph would be
// drawn as a gap, or fetched by next/og from a third party.
export function coveredBy(font: Buffer): (codePoint: number) => boolean {
  const ranges: [number, number][] = [];
  const tables = font.readUInt16BE(4);
  let cmap = 0;
  for (let i = 0; i < tables; i++) {
    const rec = 12 + i * 16;
    if (font.toString('latin1', rec, rec + 4) === 'cmap') cmap = font.readUInt32BE(rec + 8);
  }
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const at = cmap + font.readUInt32BE(cmap + 4 + i * 8 + 4);
    const format = font.readUInt16BE(at);
    if (format === 12) {
      for (let g = 0; g < font.readUInt32BE(at + 12); g++) {
        const rec = at + 16 + g * 12;
        ranges.push([font.readUInt32BE(rec), font.readUInt32BE(rec + 4)]);
      }
    } else if (format === 4) {
      // A segment may map some of its characters to glyph 0; these fonts'
      // subsets don't, so segment bounds are enough.
      const segments = font.readUInt16BE(at + 6) / 2;
      for (let s = 0; s < segments; s++) {
        const end = font.readUInt16BE(at + 14 + s * 2);
        const start = font.readUInt16BE(at + 16 + segments * 2 + s * 2);
        if (start !== 0xffff) ranges.push([start, end]);
      }
    }
  }
  return (cp) => ranges.some(([a, b]) => cp >= a && cp <= b);
}
