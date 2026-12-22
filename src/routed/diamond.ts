import { wrapText } from '../core/wrap.js';

const MIN_HEIGHT = 56;
const MIN_WIDTH = 96;

/** Lines and size of a diamond holding a title. It only offers the middle of its width to a block of text, so taller text needs a wider diamond. */
export function fitDiamond(label: string, maxWidth: number, lineHeight: number, textWidth: (s: string) => number): { lines: string[]; w: number; h: number } {
  let limit = Math.max(20, (maxWidth - 36) / 1.5);
  for (;;) {
    const lines = wrapText(label, limit, textWidth);
    const block = lines.length * lineHeight;
    const h = Math.max(MIN_HEIGHT, block * 2 + 24);
    const w = Math.max(MIN_WIDTH, Math.max(...lines.map(textWidth)) * Math.max(1.5, 1 / (1 - block / h)) + 36);
    if (w <= maxWidth || limit <= 20) return { lines, w, h };
    limit = Math.max(20, limit * .9);
  }
}
