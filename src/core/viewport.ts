/** Pan/zoom transform: screen = world * k + (x, y) */
export class Viewport {
  x = 0; y = 0; k = 1;
  width = 0; height = 0;

  centerOrigin(): void {
    this.x = this.width / 2; this.y = this.height / 2; this.k = 1;
  }

  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.x) / this.k, y: (sy - this.y) / this.k };
  }

  toScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: wx * this.k + this.x, y: wy * this.k + this.y };
  }

  zoomAt(sx: number, sy: number, factor: number): void {
    this.place(this.toWorld(sx, sy), sx, sy, this.k * factor);
  }

  /** Zooms to `k` (clamped) with the world point `w` at screen position (sx, sy). */
  place(w: { x: number; y: number }, sx: number, sy: number, k: number): void {
    this.k = Math.min(5, Math.max(.1, k));
    this.x = sx - w.x * this.k;
    this.y = sy - w.y * this.k;
  }
}
