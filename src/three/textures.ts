import * as THREE from "three";
import { Rng } from "../core/rng";

/**
 * Procedural textures drawn on <canvas>: no downloaded files needed for step 1.
 * Visual noise uses its own seeded Rng so the crate always looks the same.
 */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return [c, ctx];
}

function toTexture(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Free-form canvas texture. */
export function makeCanvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  draw(ctx);
  return toTexture(c);
}

/** Fits `text` in `maxWidth` by shrinking the font; returns the font size used. */
export function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, font: string, weight = "bold"): number {
  let s = size;
  ctx.font = `${weight} ${s}px ${font}`;
  while (ctx.measureText(text).width > maxWidth && s > 6) {
    s -= 1;
    ctx.font = `${weight} ${s}px ${font}`;
  }
  return s;
}

export const STENCIL_FONT = `"Stencil", "Impact", "Arial Black", sans-serif`;
export const MONO_FONT = `"Courier New", Courier, monospace`;

/** Worn olive-drab paint: colour map + roughness map. */
export function makePaintTextures(seed = "paint"): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const rng = new Rng(seed);
  const size = 1024;
  const [c, ctx] = canvas(size, size);
  const [r, rctx] = canvas(size, size);

  ctx.fillStyle = "#4d5233";
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = "#b4b4b4";
  rctx.fillRect(0, 0, size, size);

  // Blotchy paint variation.
  for (let i = 0; i < 900; i++) {
    const x = rng.next() * size;
    const y = rng.next() * size;
    const rad = 10 + rng.next() * 60;
    const light = rng.next() < 0.5;
    ctx.fillStyle = light ? "rgba(110,115,80,0.06)" : "rgba(25,28,15,0.07)";
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fine grain.
  for (let i = 0; i < 40000; i++) {
    const x = rng.next() * size;
    const y = rng.next() * size;
    const v = rng.next() < 0.5 ? 0 : 255;
    ctx.fillStyle = `rgba(${v},${v},${v},0.05)`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  // Scratches: bare metal shows through (lighter and shinier).
  for (let i = 0; i < 220; i++) {
    const x = rng.next() * size;
    const y = rng.next() * size;
    const len = 4 + rng.next() * 32;
    const a = rng.next() * Math.PI;
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    ctx.strokeStyle = `rgba(160,160,150,${0.2 + rng.next() * 0.3})`;
    ctx.lineWidth = 0.5 + rng.next() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    rctx.strokeStyle = "rgba(60,60,60,0.9)";
    rctx.lineWidth = ctx.lineWidth + 0.5;
    rctx.beginPath();
    rctx.moveTo(x, y);
    rctx.lineTo(x2, y2);
    rctx.stroke();
  }
  // Paint chips with rust halo.
  // Irregular chips: a cluster of small jittered blobs, rust halo first, bare metal on top.
  for (let i = 0; i < 70; i++) {
    const cx = rng.next() * size;
    const cy = rng.next() * size;
    const blobs = Array.from({ length: 3 + rng.int(0, 4) }, () => ({
      x: cx + (rng.next() - 0.5) * 9,
      y: cy + (rng.next() - 0.5) * 6,
      r: 0.8 + rng.next() * 3,
    }));
    ctx.fillStyle = "rgba(92,58,32,0.35)";
    for (const b of blobs) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(118,116,108,0.85)";
    rctx.fillStyle = "rgba(70,70,70,1)";
    for (const b of blobs) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      rctx.beginPath();
      rctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      rctx.fill();
    }
  }
  const map = toTexture(c);
  const roughnessMap = toTexture(r, false);
  for (const t of [map, roughnessMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  return { map, roughnessMap };
}

/** Transparent decal with stencilled text (for markings painted on the crate). */
export function makeStencilTexture(lines: string[], opts: { width?: number; height?: number; color?: string } = {}): THREE.CanvasTexture {
  const w = opts.width ?? 1024;
  const h = opts.height ?? 256;
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = opts.color ?? "rgba(225,220,200,0.88)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lineH = h / lines.length;
  lines.forEach((line, i) => {
    let size = lineH * 0.72;
    ctx.font = `${size}px ${STENCIL_FONT}`;
    while (ctx.measureText(line).width > w * 0.94 && size > 8) {
      size -= 2;
      ctx.font = `${size}px ${STENCIL_FONT}`;
    }
    ctx.fillText(line, w / 2, lineH * (i + 0.5));
  });
  return toTexture(c);
}

/** Engraved metal plate (opaque). */
export function makePlateTexture(lines: string[], opts: { width?: number; height?: number; bg?: string; fg?: string; font?: string } = {}): THREE.CanvasTexture {
  const w = opts.width ?? 512;
  const h = opts.height ?? 256;
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = opts.bg ?? "#8d8a7c";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = opts.fg ?? "#1e1d19";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lineH = (h - 40) / lines.length;
  lines.forEach((line, i) => {
    let size = lineH * 0.6;
    ctx.font = `bold ${size}px ${opts.font ?? MONO_FONT}`;
    while (ctx.measureText(line).width > w * 0.86 && size > 8) {
      size -= 2;
      ctx.font = `bold ${size}px ${opts.font ?? MONO_FONT}`;
    }
    ctx.fillText(line, w / 2, 20 + lineH * (i + 0.5));
  });
  return toTexture(c);
}

/**
 * Timer display: orange glowing tube digits + strike lamps.
 * Strikes are shown with a ✕ symbol (lit) or a dot (unlit): never colour alone.
 */
export function drawTimer(ctx: CanvasRenderingContext2D, w: number, h: number, time: string, strikes: number, maxStrikes: number): void {
  ctx.fillStyle = "#0c0b0a";
  ctx.fillRect(0, 0, w, h);
  // Tube windows.
  const digits = [...time];
  const tubeW = w / 6.2;
  const startX = (w - tubeW * digits.length) / 2;
  digits.forEach((d, i) => {
    const x = startX + i * tubeW;
    if (d !== ":") {
      ctx.fillStyle = "#1b1612";
      ctx.fillRect(x + 6, h * 0.08, tubeW - 12, h * 0.56);
    }
    ctx.save();
    ctx.font = `bold ${h * 0.46}px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(255,120,20,0.95)";
    ctx.shadowBlur = 24;
    ctx.fillStyle = "#ffae4a";
    ctx.fillText(d, x + tubeW / 2, h * 0.37);
    ctx.restore();
  });
  // Strike lamps.
  const lampY = h * 0.83;
  const gap = w / (maxStrikes + 1);
  ctx.font = `bold ${h * 0.11}px ${MONO_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#b9b2a0";
  ctx.fillText("ERR", w * 0.03, lampY);
  for (let i = 0; i < maxStrikes; i++) {
    const x = gap * (i + 1) + w * 0.05;
    const lit = i < strikes;
    ctx.beginPath();
    ctx.arc(x, lampY, h * 0.085, 0, Math.PI * 2);
    ctx.fillStyle = lit ? "#d8311f" : "#2a2522";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#5a554e";
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.save();
    if (lit) {
      ctx.shadowColor = "rgba(255,60,30,0.9)";
      ctx.shadowBlur = 14;
    }
    ctx.fillStyle = lit ? "#fff3e6" : "#6b645c";
    ctx.font = `bold ${h * (lit ? 0.13 : 0.09)}px ${MONO_FONT}`;
    ctx.fillText(lit ? "✕" : "·", x, lampY + 1);
    ctx.restore();
  }
}

export function makeTimerCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D, THREE.CanvasTexture] {
  const [c, ctx] = canvas(512, 384);
  return [c, ctx, toTexture(c)];
}

/**
 * Stencilled paint that has lived: chipped letters, specks missing, a few scratches through it.
 * The paint sits *in* the surface instead of floating on it. Transparent.
 */
export function makeWornStencil(text: string, opts: { width?: number; height?: number; color?: string; seed?: string } = {}): THREE.CanvasTexture {
  const w = opts.width ?? 512;
  const h = opts.height ?? 96;
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = opts.color ?? "rgba(222,216,196,0.9)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = h * 0.78;
  ctx.font = `${size}px ${STENCIL_FONT}`;
  while (ctx.measureText(text).width > w * 0.94 && size > 8) {
    size -= 1;
    ctx.font = `${size}px ${STENCIL_FONT}`;
  }
  ctx.fillText(text, w / 2, h / 2 + 2);
  erode(ctx, w, h, new Rng(`stencil:${opts.seed ?? text}`), 1);
  return toTexture(c);
}

/** Removes paint: chips, pin-holes and scratches (destination-out). `amount` ≈ 0.5 light … 1.5 heavy. */
export function erode(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng, amount: number): void {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  const area = (w * h) / 50000;
  for (let i = 0; i < 260 * area * amount; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.3 + rng.next() * 0.7})`;
    ctx.beginPath();
    ctx.arc(rng.next() * w, rng.next() * h, 0.4 + rng.next() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 14 * area * amount; i++) {
    // Irregular chip.
    const x = rng.next() * w;
    const y = rng.next() * h;
    const r = 1.5 + rng.next() * 4;
    ctx.fillStyle = "rgba(0,0,0,1)";
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const rr = r * (0.5 + rng.next() * 0.7);
      if (k === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.lineCap = "round";
  for (let i = 0; i < 4 * area * amount; i++) {
    const x = rng.next() * w;
    const y = rng.next() * h;
    const a = rng.next() * Math.PI;
    const len = 10 + rng.next() * w * 0.3;
    ctx.strokeStyle = `rgba(0,0,0,${0.5 + rng.next() * 0.5})`;
    ctx.lineWidth = 0.6 + rng.next() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
  // Dirt settled along the edges of the letters.
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  for (let i = 0; i < 30 * area; i++) {
    const x = rng.next() * w;
    const y = rng.next() * h;
    const r = 6 + rng.next() * 20;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(60,50,35,${0.15 + rng.next() * 0.2})`);
    g.addColorStop(1, "rgba(60,50,35,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}

/**
 * Letters struck into metal with a punch: dark recess, light catching the lower-right lip.
 * Draws on the current canvas (no background).
 */
export function stampText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, font = MONO_FONT, dark = "rgba(20,18,14,0.9)"): void {
  ctx.save();
  ctx.font = `bold ${size}px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const o = Math.max(1, size * 0.045);
  ctx.fillStyle = "rgba(255,250,235,0.35)";
  ctx.fillText(text, x + o, y + o);
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillText(text, x - o * 0.6, y - o * 0.6);
  ctx.fillStyle = dark;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * Embossing-tape label: black vinyl tape, letters pushed up and whitened by the press.
 * Returns colour and bump maps.
 */
export function makeEmbossedTape(text: string, w = 512, h = 96): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const rng = new Rng(`tape:${text}`);
  const draw = (bump: boolean) => {
    const [c, ctx] = canvas(w, h);
    ctx.fillStyle = bump ? "#404040" : "#141516";
    ctx.fillRect(0, 0, w, h);
    if (!bump) {
      // Vinyl sheen and grime.
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = `rgba(255,255,255,${rng.next() * 0.04})`;
        ctx.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    }
    // Raised rims along the tape edges.
    ctx.fillStyle = bump ? "#707070" : "rgba(255,255,255,0.06)";
    ctx.fillRect(0, 0, w, 4);
    ctx.fillRect(0, h - 4, w, 4);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = h * 0.62;
    ctx.font = `bold ${size}px ${MONO_FONT}`;
    while (ctx.measureText(text).width > w * 0.9 && size > 8) {
      size -= 1;
      ctx.font = `bold ${size}px ${MONO_FONT}`;
    }
    if (bump) {
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "#ffffff";
      ctx.shadowBlur = 3;
      ctx.fillText(text, w / 2, h / 2 + 2);
    } else {
      ctx.fillStyle = "rgba(236,236,230,0.95)";
      ctx.fillText(text, w / 2, h / 2 + 2);
      // Stress-whitening is never even.
      ctx.globalCompositeOperation = "source-atop";
      for (let i = 0; i < 500; i++) {
        ctx.fillStyle = `rgba(20,20,20,${rng.next() * 0.35})`;
        ctx.fillRect(rng.next() * w, rng.next() * h, 1 + rng.next() * 2, 1 + rng.next() * 2);
      }
    }
    const t = toTexture(c, !bump);
    return t;
  };
  return { map: draw(false), bump: draw(true) };
}
