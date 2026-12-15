import { Rng } from "../core/rng";

/**
 * Procedural textures for the paper manual, drawn once on a canvas and used as CSS backgrounds.
 * No image file, so nothing to license.
 */

let paperUrl: string | null = null;
let grungeUrl: string | null = null;

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

/** Aged paper: base tone, grain, fibres and a few foxing spots. Tiles seamlessly enough at 512 px. */
export function paperTexture(): string {
  if (paperUrl) return paperUrl;
  const rng = new Rng("manual-paper");
  const S = 512;
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = "#ece0bf";
  ctx.fillRect(0, 0, S, S);
  // Grain: per-pixel tone jitter.
  const img = ctx.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rng.next() - 0.5) * 16;
    img.data[i] = img.data[i]! + n;
    img.data[i + 1] = img.data[i + 1]! + n;
    img.data[i + 2] = img.data[i + 2]! + n * 0.8;
  }
  ctx.putImageData(img, 0, 0);
  // Fibres: short faint strokes in every direction.
  for (let i = 0; i < 900; i++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const a = rng.next() * Math.PI;
    const l = 3 + rng.next() * 12;
    ctx.strokeStyle = rng.chance(0.5) ? "rgba(120, 95, 55, 0.07)" : "rgba(255, 250, 235, 0.10)";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  // Foxing: small rusty spots.
  for (let i = 0; i < 14; i++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const r = 1 + rng.next() * 5;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(140, 90, 40, 0.22)");
    g.addColorStop(1, "rgba(140, 90, 40, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  paperUrl = c.toDataURL("image/png");
  return paperUrl;
}

/** Rubber-stamp wear: an alpha mask with holes where the ink did not take. */
export function grungeMask(): string {
  if (grungeUrl) return grungeUrl;
  const rng = new Rng("manual-grunge");
  const S = 256;
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, S, S);
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 260; i++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const r = 0.5 + rng.next() * (rng.chance(0.1) ? 7 : 2.2);
    ctx.fillStyle = `rgba(0,0,0,${0.35 + rng.next() * 0.6})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rng.next()), rng.next() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  grungeUrl = c.toDataURL("image/png");
  return grungeUrl;
}
