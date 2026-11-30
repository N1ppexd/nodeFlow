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

  zoomAt(sx: number, sy: number, factor: number): void {
    const w = this.toWorld(sx, sy);
    this.k = Math.min(5, Math.max(.1, this.k * factor));
    this.x = sx - w.x * this.k;
    this.y = sy - w.y * this.k;
  }
}
