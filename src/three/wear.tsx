import { useMemo } from "react";
import * as THREE from "three";
import { Rng } from "../core/rng";

/**
 * Wear and imperfections for small parts (screws, levers, jacks, handsets, cables…).
 * Grayscale canvas maps multiply the material colour, so one set of textures serves every colour.
 * Each material gets a clone with its own offset/rotation so no two parts look stamped from the same mould.
 * Visual noise only: its Rng never touches game logic.
 */

export type WearKind = "metal" | "brushed" | "plastic" | "rubber";

interface WearMaps {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const SIZE = 256;
const cache = new Map<WearKind, WearMaps>();

function layer(draw: (ctx: CanvasRenderingContext2D) => void, srgb: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  draw(ctx);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const grey = (v: number, a = 1) => {
  const g = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `rgba(${g},${g},${g},${a})`;
};

/** Seamless-ish noise blotches: drawn 9 times shifted so the edges wrap. */
function blotches(ctx: CanvasRenderingContext2D, rng: Rng, n: number, rMin: number, rMax: number, value: () => number, alpha: number) {
  for (let i = 0; i < n; i++) {
    const x = rng.next() * SIZE;
    const y = rng.next() * SIZE;
    const r = rMin + rng.next() * (rMax - rMin);
    const v = value();
    for (const dx of [-SIZE, 0, SIZE])
      for (const dy of [-SIZE, 0, SIZE]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, grey(v, alpha));
        g.addColorStop(1, grey(v, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
  }
}

function scratches(ctx: CanvasRenderingContext2D, rng: Rng, n: number, value: number, alpha: number, maxLen: number, width = 1) {
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = rng.next() * SIZE;
    const y = rng.next() * SIZE;
    const a = rng.next() * Math.PI * 2;
    const len = 4 + rng.next() * maxLen;
    const bend = (rng.next() - 0.5) * 0.6;
    ctx.strokeStyle = grey(value, alpha * (0.4 + rng.next() * 0.6));
    ctx.lineWidth = width * (0.5 + rng.next());
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(a + bend) * len * 0.5,
      y + Math.sin(a + bend) * len * 0.5,
      x + Math.cos(a) * len,
      y + Math.sin(a) * len,
    );
    ctx.stroke();
  }
}

function grain(ctx: CanvasRenderingContext2D, rng: Rng, n: number, spread: number) {
  for (let i = 0; i < n; i++) {
    const v = 0.5 + (rng.next() - 0.5) * spread;
    ctx.fillStyle = grey(v, 0.35);
    ctx.fillRect(Math.floor(rng.next() * SIZE), Math.floor(rng.next() * SIZE), 1 + rng.int(0, 1), 1 + rng.int(0, 1));
  }
}

/** Horizontal streaks (U direction = around a cylinder, along a lathe profile). */
function streaks(ctx: CanvasRenderingContext2D, rng: Rng, n: number, spread: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    const y = rng.next() * SIZE;
    ctx.fillStyle = grey(0.5 + (rng.next() - 0.5) * spread, alpha);
    ctx.fillRect(0, y, SIZE, 0.6 + rng.next() * 1.2);
  }
}

function build(kind: WearKind): WearMaps {
  const rng = new Rng(`wear:${kind}`);
  const r = () => rng.derive(String(rng.next()));
  switch (kind) {
    case "metal":
    case "brushed": {
      const brushed = kind === "brushed";
      const s1 = r();
      const s2 = r();
      const map = layer((ctx) => {
        ctx.fillStyle = grey(0.86);
        ctx.fillRect(0, 0, SIZE, SIZE);
        if (brushed) streaks(ctx, s1.derive("s"), 260, 0.35, 0.35);
        blotches(ctx, s1.derive("b"), 14, 10, 40, () => 0.55 + s1.next() * 0.25, 0.25); // tarnish
        blotches(ctx, s1.derive("o"), 5, 4, 12, () => 0.35, 0.3); // oxidation spots
        scratches(ctx, s1.derive("k"), 70, 1, 0.55, 30); // bright scratches
        scratches(ctx, s1.derive("d"), 30, 0.3, 0.35, 18); // grime in the deeper ones
      }, true);
      const roughnessMap = layer((ctx) => {
        ctx.fillStyle = grey(0.5);
        ctx.fillRect(0, 0, SIZE, SIZE);
        if (brushed) streaks(ctx, s2.derive("s"), 200, 0.4, 0.4);
        blotches(ctx, s2.derive("b"), 18, 12, 45, () => 0.35 + s2.next() * 0.5, 0.35); // fingerprints, dull patches
        scratches(ctx, s2.derive("k"), 70, 0.85, 0.5, 30);
      }, false);
      const bumpMap = layer((ctx) => {
        ctx.fillStyle = grey(0.5);
        ctx.fillRect(0, 0, SIZE, SIZE);
        if (brushed) streaks(ctx, s2.derive("bs"), 220, 0.5, 0.5);
        scratches(ctx, s2.derive("bk"), 80, 0.2, 0.8, 30);
        blotches(ctx, s2.derive("dent"), 6, 3, 9, () => 0.25, 0.5); // small dents
      }, false);
      return { map, roughnessMap, bumpMap };
    }
    case "plastic": {
      const s = r();
      const map = layer((ctx) => {
        ctx.fillStyle = grey(0.9);
        ctx.fillRect(0, 0, SIZE, SIZE);
        blotches(ctx, s.derive("m"), 40, 6, 30, () => 0.7 + s.next() * 0.3, 0.18); // bakelite mottling
        grain(ctx, s.derive("g"), 3000, 0.5);
        scratches(ctx, s.derive("k"), 45, 1, 0.3, 22); // light scuffs
      }, true);
      const roughnessMap = layer((ctx) => {
        ctx.fillStyle = grey(0.42);
        ctx.fillRect(0, 0, SIZE, SIZE);
        blotches(ctx, s.derive("rb"), 20, 15, 50, () => 0.2 + s.next() * 0.55, 0.4); // worn shiny by hands
        scratches(ctx, s.derive("rk"), 45, 0.8, 0.5, 22);
      }, false);
      const bumpMap = layer((ctx) => {
        ctx.fillStyle = grey(0.5);
        ctx.fillRect(0, 0, SIZE, SIZE);
        grain(ctx, s.derive("bg"), 5000, 0.6);
        scratches(ctx, s.derive("bk"), 40, 0.25, 0.7, 22);
      }, false);
      return { map, roughnessMap, bumpMap };
    }
    case "rubber": {
      const s = r();
      const map = layer((ctx) => {
        ctx.fillStyle = grey(0.88);
        ctx.fillRect(0, 0, SIZE, SIZE);
        blotches(ctx, s.derive("d"), 25, 8, 30, () => 0.65 + s.next() * 0.3, 0.25); // dust, dried patches
        grain(ctx, s.derive("g"), 6000, 0.7);
      }, true);
      const roughnessMap = layer((ctx) => {
        ctx.fillStyle = grey(0.75);
        ctx.fillRect(0, 0, SIZE, SIZE);
        blotches(ctx, s.derive("r"), 20, 10, 35, () => 0.5 + s.next() * 0.4, 0.35);
      }, false);
      const bumpMap = layer((ctx) => {
        ctx.fillStyle = grey(0.5);
        ctx.fillRect(0, 0, SIZE, SIZE);
        grain(ctx, s.derive("bg"), 9000, 0.9);
        // Fine creases across the cable (V = along its length).
        ctx.strokeStyle = grey(0.3, 0.6);
        for (let i = 0; i < 26; i++) {
          const y = s.next() * SIZE;
          ctx.lineWidth = 0.8 + s.next() * 1.4;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(SIZE * 0.3, y + (s.next() - 0.5) * 10, SIZE * 0.7, y + (s.next() - 0.5) * 10, SIZE, y);
          ctx.stroke();
        }
      }, false);
      return { map, roughnessMap, bumpMap };
    }
  }
}

function maps(kind: WearKind): WearMaps {
  let m = cache.get(kind);
  if (!m) {
    m = build(kind);
    cache.set(kind, m);
  }
  return m;
}

function variant(t: THREE.Texture, rng: Rng, repeat: [number, number]): THREE.Texture {
  const c = t.clone(); // shares the image: uploaded once
  c.offset.set(rng.next(), rng.next());
  c.repeat.set(repeat[0], repeat[1]);
  c.needsUpdate = true;
  return c;
}

const DEFAULTS: Record<WearKind, { metalness: number; roughness: number; bump: number }> = {
  metal: { metalness: 0.9, roughness: 0.45, bump: 0.0006 },
  brushed: { metalness: 0.92, roughness: 0.4, bump: 0.0005 },
  plastic: { metalness: 0.02, roughness: 0.55, bump: 0.0004 },
  rubber: { metalness: 0, roughness: 0.9, bump: 0.0007 },
};

export interface WornProps {
  kind: WearKind;
  color: THREE.ColorRepresentation;
  /** Changes which patch of wear this part shows. */
  seed?: string;
  metalness?: number;
  roughness?: number;
  repeat?: [number, number];
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
}

/** meshStandardMaterial with wear maps: drop-in replacement inside a <mesh>. */
export function Worn({ kind, color, seed = "", metalness, roughness, repeat = [1, 1], emissive, emissiveIntensity }: WornProps) {
  const tex = useMemo(() => {
    const m = maps(kind);
    const rng = new Rng(`variant:${kind}:${seed}`);
    return {
      map: variant(m.map, rng, repeat),
      roughnessMap: variant(m.roughnessMap, rng, repeat),
      bumpMap: variant(m.bumpMap, rng, repeat),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, seed, repeat[0], repeat[1]]);
  const d = DEFAULTS[kind];
  return (
    <meshStandardMaterial
      color={color}
      map={tex.map}
      roughnessMap={tex.roughnessMap}
      bumpMap={tex.bumpMap}
      bumpScale={d.bump}
      metalness={metalness ?? d.metalness}
      // The roughness map is centred on 0.5: scale it so the base value matches.
      roughness={Math.min(1, (roughness ?? d.roughness) * 2)}
      emissive={emissive ?? "#000000"}
      emissiveIntensity={emissiveIntensity ?? 0}
    />
  );
}

/**
 * Cylinder with filleted edges (lathe profile), optionally tapered and slightly out of round:
 * real turned or moulded parts never have razor-sharp rims.
 */
export function roundedCylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  fillet: number,
  radialSegments = 32,
): THREE.LatheGeometry {
  const f = Math.min(fillet, radiusTop * 0.9, radiusBottom * 0.9, height / 2.2);
  const h = height / 2;
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, -h)];
  const arc = (cx: number, cy: number, from: number, to: number) => {
    for (let i = 0; i <= 6; i++) {
      const a = from + ((to - from) * i) / 6;
      pts.push(new THREE.Vector2(cx + Math.cos(a) * f, cy + Math.sin(a) * f));
    }
  };
  arc(radiusBottom - f, -h + f, -Math.PI / 2, 0);
  arc(radiusTop - f, h - f, 0, Math.PI / 2);
  pts.push(new THREE.Vector2(0, h));
  const g = new THREE.LatheGeometry(pts, radialSegments);
  g.computeVertexNormals();
  return g;
}

const geoCache = new Map<string, THREE.BufferGeometry>();

/** Cached rounded cylinder, same argument order as cylinderGeometry plus the fillet. */
export function RCyl({ args }: { args: [number, number, number, number, number?] }) {
  const key = args.join(",");
  let g = geoCache.get(key);
  if (!g) {
    g = roundedCylinder(args[0], args[1], args[2], args[3], args[4]);
    geoCache.set(key, g);
  }
  return <primitive object={g} attach="geometry" />;
}
