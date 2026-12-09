/** Width of `text` in world units at a font size in px (system-ui). */
export type TextMeasurer = (text: string, size: number) => number;

let custom: TextMeasurer | null = null;
let canvas: CanvasRenderingContext2D | null = null;
const cache = new Map<string, number>();

/**
 * Replaces how text is measured, e.g. on a platform without a DOM (React Native) or in tests. Node sizes, title wrapping and
 * link-label backgrounds all use it. Call it before graphs are mounted: sizes computed earlier are cached. `null` restores the default.
 */
export function setTextMeasurer(measure: TextMeasurer | null): void {
  custom = measure;
  cache.clear();
}

/** Width of `text` at `size` px. Defaults to measuring with an offscreen browser canvas. */
export function measureText(text: string, size: number): number {
  const key = `${size}|${text}`;
  let w = cache.get(key);
  if (w === undefined) {
    if (custom) w = custom(text, size);
    else {
      canvas ??= document.createElement('canvas').getContext('2d')!;
      canvas.font = `${size}px system-ui, sans-serif`;
      w = canvas.measureText(text).width;
    }
    if (cache.size > 4000) cache.clear();
    cache.set(key, w);
  }
  return w;
}
