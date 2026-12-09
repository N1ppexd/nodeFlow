import type { Viewport } from '../core/viewport.js';
import type { DrawCommand, Scene } from './scene.js';

/** Draws a scene on a 2D canvas context: clears it, applies the view's pan and zoom (times `dpr`), then paints the commands in order. */
export function paintScene(ctx: CanvasRenderingContext2D, scene: Scene, viewport: Viewport, dpr = 1): void {
  const v = viewport;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, v.width, v.height);
  ctx.setTransform(dpr * v.k, 0, 0, dpr * v.k, dpr * v.x, dpr * v.y);
  ctx.textAlign = 'center';
  for (const c of scene.commands) paintCommand(ctx, c);
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}

function paintCommand(ctx: CanvasRenderingContext2D, c: DrawCommand): void {
  ctx.globalAlpha = c.alpha ?? 1;
  ctx.setLineDash(c.dash ?? []);
  if (c.type === 'text') {
    ctx.font = `${c.size}px system-ui, sans-serif`;
    ctx.textBaseline = c.baseline;
    ctx.fillStyle = c.fill ?? '#fff';
    ctx.fillText(c.text, c.x, c.y);
    return;
  }
  ctx.beginPath();
  if (c.type === 'rect') {
    if (c.radius !== undefined) ctx.roundRect(c.x, c.y, c.w, c.h, c.radius);
    else ctx.rect(c.x, c.y, c.w, c.h);
  } else if (c.type === 'circle') {
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
  } else {
    c.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    if (c.closed) ctx.closePath();
  }
  if (c.fill) { ctx.fillStyle = c.fill; ctx.fill(); }
  if (c.stroke) { ctx.strokeStyle = c.stroke; ctx.lineWidth = c.lineWidth ?? 1; ctx.stroke(); }
}

/** Paints scenes on a browser canvas, keeping its backing store matched to its CSS size and the device pixel ratio. */
export class CanvasPainter {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly dpr = window.devicePixelRatio || 1;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly viewport: Viewport) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  /** Matches the canvas backing store to its CSS size; centres the view the first time it gets a size. */
  resize(): void {
    const v = this.viewport;
    const first = v.width === 0;
    v.width = this.canvas.clientWidth;
    v.height = this.canvas.clientHeight;
    this.canvas.width = v.width * this.dpr;
    this.canvas.height = v.height * this.dpr;
    if (first && v.width > 0) v.centerOrigin();
  }

  paint(scene: Scene): void {
    paintScene(this.ctx, scene, this.viewport, this.dpr);
  }
}
