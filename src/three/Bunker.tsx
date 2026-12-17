import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rng } from "../core/rng";
import { playLampBuzz } from "../audio/sfx";
import { CRATE } from "./layout";
import { makeCanvasTexture } from "./textures";
import { Worn } from "./wear";

/**
 * The bunker around the crate, kept light on purpose: no walls, only a round pool of concrete floor
 * fading into the dark, a steel table and a hanging lamp. One small procedural texture for the floor, no extra shadow-casting light: the crate stays the brightest thing on screen.
 */

const TABLE_TOP = -CRATE.h / 2;
const FLOOR_Y = TABLE_TOP - 0.76;
/** Key light (unchanged from before the bunker: it lights the modules' faces). */
const KEY_POSITION: [number, number, number] = [1.2, 2.4, 1.6];
/** Hanging lamp right above the middle of the crate. */
const LAMP: [number, number, number] = [0, 0.92, 0];

/**
 * Concrete floor slabs laid in running bond (every other row shifted by half a slab): each slab
 * its own shade, chamfered joints, a chipped corner now and then, fine grain and a few stains.
 */
function slabTexture() {
  const S = 1024;
  const COLS = 4;
  const ROWS = 8;
  const sw = S / COLS;
  const sh = S / ROWS;
  const rng = new Rng("bunker-slabs");
  const t = makeCanvasTexture(S, S, (ctx) => {
    ctx.fillStyle = "#5d5b55";
    ctx.fillRect(0, 0, S, S);
    for (let r = 0; r < ROWS; r++) {
      const shift = r % 2 ? sw / 2 : 0;
      for (let c = -1; c < COLS; c++) {
        const x = c * sw + shift;
        const y = r * sh;
        // Slab body: slightly different tone and a soft gradient across it
        const tone = 82 + Math.round((rng.next() - 0.5) * 16);
        const g = ctx.createLinearGradient(x, y, x + sw, y + sh);
        g.addColorStop(0, `rgb(${tone + 4},${tone + 2},${tone - 4})`);
        g.addColorStop(1, `rgb(${tone - 5},${tone - 6},${tone - 10})`);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, sw, sh);
        // Chamfered joint: dark groove with a light lip on one side
        ctx.fillStyle = "rgba(10,9,8,0.75)";
        ctx.fillRect(x, y, sw, 4);
        ctx.fillRect(x, y, 4, sh);
        ctx.fillStyle = "rgba(255,255,255,0.07)";
        ctx.fillRect(x + 4, y + 4, sw - 4, 2);
        ctx.fillRect(x + 4, y + 4, 2, sh - 4);
        // Imperfections on some slabs only
        const chip = (cx: number, cy: number, size: number) => {
          ctx.fillStyle = "rgba(14,12,10,0.8)";
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let k = 0; k < 7; k++) ctx.lineTo(cx + (rng.next() - 0.5) * size, cy + (rng.next() - 0.5) * size);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.06)";
          ctx.fillRect(cx - size * 0.2, cy - size * 0.2, size * 0.25, 1.5);
        };
        if (rng.next() < 0.25) chip(x + (rng.next() < 0.5 ? 4 : sw), y + (rng.next() < 0.5 ? 4 : sh), 18);
        if (rng.next() < 0.3) {
          // Nicked edge: a few small bites along one side
          const horizontal = rng.next() < 0.5;
          const n = 1 + rng.int(0, 2);
          for (let k = 0; k < n; k++) {
            const along = 0.15 + rng.next() * 0.7;
            if (horizontal) chip(x + sw * along, y + 5, 8 + rng.next() * 8);
            else chip(x + 5, y + sh * along, 8 + rng.next() * 8);
          }
        }
        if (rng.next() < 0.18) {
          // Crack across the slab, from one edge, branching once
          let cx = x + 6 + rng.next() * (sw - 12);
          let cy = y + 5;
          let a = Math.PI / 2 + (rng.next() - 0.5) * 0.8;
          const pts: Array<[number, number]> = [[cx, cy]];
          while (cy < y + sh - 4 && cx > x + 4 && cx < x + sw - 2) {
            a += (rng.next() - 0.5) * 0.7;
            a = Math.min(Math.PI * 0.85, Math.max(Math.PI * 0.15, a));
            cx += Math.cos(a) * 4;
            cy += Math.sin(a) * 4;
            pts.push([cx, cy]);
          }
          ctx.strokeStyle = "rgba(6,5,4,0.85)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
          ctx.stroke();
          const fork = pts[Math.floor(pts.length / 2)];
          if (fork) {
            let [fx, fy] = fork;
            let fa = rng.next() < 0.5 ? 0.3 : Math.PI - 0.3;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(fx, fy);
            for (let k = 0; k < 6 + rng.int(0, 6); k++) {
              fa += (rng.next() - 0.5) * 0.8;
              fx += Math.cos(fa) * 4;
              fy += Math.sin(fa) * 4;
              ctx.lineTo(fx, fy);
            }
            ctx.stroke();
          }
        }
      }
    }
    // Fine grain over everything
    for (let i = 0; i < 9000; i++) {
      const v = rng.next();
      ctx.fillStyle = v < 0.5 ? `rgba(0,0,0,${v * 0.1})` : `rgba(255,255,255,${(v - 0.5) * 0.06})`;
      ctx.fillRect(rng.next() * S, rng.next() * S, 1 + rng.next() * 2, 1 + rng.next() * 2);
    }
    // A few pits only
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.2 + rng.next() * 0.3})`;
      ctx.beginPath();
      ctx.arc(rng.next() * S, rng.next() * S, 0.8 + rng.next() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // One hairline crack and some stains
    let x = rng.next() * S;
    let y = rng.next() * S;
    let a = rng.next() * Math.PI * 2;
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 30; k++) {
      a += (rng.next() - 0.5) * 0.8;
      x += Math.cos(a) * 7;
      y += Math.sin(a) * 7;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = 0; i < 10; i++) {
      const sx = rng.next() * S;
      const sy = rng.next() * S;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 50 + rng.next() * 120);
      g.addColorStop(0, `rgba(30,28,22,${0.12 + rng.next() * 0.15})`);
      g.addColorStop(1, "rgba(30,28,22,0)");
      ctx.fillStyle = g;
      ctx.fillRect(sx - 200, sy - 200, 400, 400);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Darkness veil over the floor: clear around the crate, closing in very gradually. */
function veilTexture() {
  const t = makeCanvasTexture(512, 512, (ctx) => {
    const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
    for (let i = 0; i <= 32; i++) {
      const u = i / 32;
      const x = Math.min(1, Math.max(0, (u - 0.1) / 0.85));
      // Smootherstep: zero slope at both ends, so neither the start nor the end of the fade shows.
      const v = x * x * x * (x * (x * 6 - 15) + 10);
      const c = Math.round(255 * v);
      g.addColorStop(u, `rgb(${c},${c},${c})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const FLOOR_SIZE = 12;
/** Same as the scene background, so the veiled floor melts into it exactly. */
export const BUNKER_DARK = "#0f1112";

function Floor() {
  const map = useMemo(() => {
    const t = slabTexture();
    t.repeat.set(7, 7);
    return t;
  }, []);
  const veil = useMemo(veilTexture, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, 0]} receiveShadow>
        <planeGeometry args={[FLOOR_SIZE, FLOOR_SIZE]} />
        <meshStandardMaterial map={map} bumpMap={map} bumpScale={0.6} color="#6f6c64" roughness={0.9} />
      </mesh>
      {/* A round pool of floor around the crate whatever the camera angle (the fog follows the
          camera, this does not): a veil of the background colour, untouched by tone mapping so it
          matches the background exactly, opaque at its square edge. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y + 0.003, 0]}>
        <planeGeometry args={[FLOOR_SIZE + 0.2, FLOOR_SIZE + 0.2]} />
        <meshBasicMaterial color={BUNKER_DARK} alphaMap={veil} transparent depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
}

/** Steel field table under the crate. */
function Table() {
  const top = { w: 1.5, d: 0.95, t: 0.04 };
  return (
    <group>
      <mesh position={[0, TABLE_TOP - top.t / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[top.w, top.t, top.d]} />
        <Worn kind="metal" color="#3e4136" seed="table" metalness={0.45} roughness={0.7} repeat={[3, 2]} />
      </mesh>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (top.w / 2 - 0.06), (TABLE_TOP - top.t + FLOOR_Y) / 2, sz * (top.d / 2 - 0.06)]} castShadow>
            <boxGeometry args={[0.04, TABLE_TOP - top.t - FLOOR_Y, 0.04]} />
            <Worn kind="metal" color="#34372f" seed={`leg${sx}${sz}`} metalness={0.5} roughness={0.6} />
          </mesh>
        )),
      )}
    </group>
  );
}

export interface Flicker {
  at: number;
  /** Light level per step (1 = full) and how long each step lasts, in seconds. */
  steps: Array<{ k: number; s: number }>;
  len: number;
}

/**
 * When and how the lamp flickers (seconds since the scene appeared): 2 or 3 times per game, at
 * random moments at least 30 s apart, each one a different stutter of dips and short blackouts.
 */
export function lampFlickers(seed: string, durationS: number): Flicker[] {
  const rng = new Rng(`lamp:${seed}`);
  const n = rng.int(2, 3);
  const from = 35;
  const to = Math.max(from + 70, durationS - 20);
  let times: number[] = [];
  for (let attempt = 0; attempt < 50; attempt++) {
    times = Array.from({ length: n }, () => from + rng.next() * (to - from)).sort((a, b) => a - b);
    if (times.every((t, i) => i === 0 || t - times[i - 1]! >= 30)) break;
  }
  return times.map((at) => {
    const steps: Flicker["steps"] = [];
    const count = rng.int(3, 9);
    for (let i = 0; i < count; i++) {
      const r = rng.next();
      // Dip, near blackout, or a long drop now and then; full light between them.
      const k = r < 0.2 ? 0.02 : r < 0.75 ? 0.15 + rng.next() * 0.35 : 0.6;
      steps.push({ k, s: (r < 0.1 ? 0.25 : 0.03) + rng.next() * 0.14 });
      if (i < count - 1) steps.push({ k: 1, s: 0.02 + rng.next() * 0.12 });
    }
    return { at, steps, len: steps.reduce((sum, x) => sum + x.s, 0) };
  });
}

function levelAt(f: Flicker, u: number): number {
  for (const st of f.steps) {
    if (u < st.s) return st.k;
    u -= st.s;
  }
  return 1;
}

/**
 * Lighting: the key spotlight (shadows, module faces) and the hanging enamel lamp over the table,
 * seen from afar. Both stutter together two or three times per game, at moments drawn from the
 * game code (the same for both players).
 */
function Lamps({ seed, durationS }: { seed: string; durationS: number }) {
  const key = useRef<THREE.SpotLight>(null);
  const glow = useRef<THREE.PointLight>(null);
  const bulb = useRef<THREE.MeshStandardMaterial>(null);
  const flickers = useMemo(() => lampFlickers(seed, durationS), [seed, durationS]);
  const played = useRef(new Set<number>());
  const KEY = 28;
  const GLOW = 0.9;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    let k = 1;
    flickers.forEach((f, i) => {
      const u = t - f.at;
      if (u < 0 || u > f.len) return;
      if (!played.current.has(i)) {
        played.current.add(i);
        playLampBuzz(f.len);
      }
      k = levelAt(f, u);
    });
    if (key.current) key.current.intensity = KEY * k;
    if (glow.current) glow.current.intensity = GLOW * k;
    if (bulb.current) bulb.current.emissiveIntensity = 4 * k;
  });
  const cable = 3;
  return (
    <group>
      <spotLight
        ref={key}
        position={KEY_POSITION}
        angle={0.55}
        penumbra={0.6}
        intensity={KEY}
        color="#ffdcae"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0001}
        shadow-normalBias={0.0015}
        shadow-camera-near={1}
        shadow-camera-far={6}
      />
      <group position={LAMP}>
        {/* Cable up into the dark */}
        <mesh position={[0, 0.06 + cable / 2, 0]}>
          <cylinderGeometry args={[0.0035, 0.0035, cable, 6]} />
          <meshStandardMaterial color="#141414" roughness={0.7} />
        </mesh>
        {/* Bakelite socket */}
        <mesh position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.018, 0.022, 0.05, 16]} />
          <meshStandardMaterial color="#1b1a18" roughness={0.45} />
        </mesh>
        {/* Enamel shade: black outside, white inside, rolled rim */}
        <mesh position={[0, -0.02, 0]}>
          <cylinderGeometry args={[0.03, 0.15, 0.1, 32, 1, true]} />
          <meshStandardMaterial color="#0e0e0e" roughness={0.4} metalness={0.2} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -0.02, 0]}>
          <cylinderGeometry args={[0.027, 0.143, 0.097, 32, 1, true]} />
          <meshStandardMaterial color="#e9e4d6" roughness={0.4} side={THREE.BackSide} emissive="#ffe2b0" emissiveIntensity={0.15} />
        </mesh>
        <mesh position={[0, -0.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.15, 0.004, 8, 40]} />
          <meshStandardMaterial color="#0e0e0e" roughness={0.4} metalness={0.2} />
        </mesh>
        <mesh position={[0, -0.04, 0]}>
          <sphereGeometry args={[0.026, 16, 12]} />
          <meshStandardMaterial ref={bulb} color="#fff4dc" emissive="#ffd9a0" emissiveIntensity={4} toneMapped={false} />
        </mesh>
        {/* Warm pool of light on the lid and the table, no shadow (cheap) */}
        <pointLight ref={glow} position={[0, -0.06, 0]} intensity={GLOW} distance={2.2} decay={2} color="#ffd29a" />
      </group>
    </group>
  );
}

export function Bunker({ seed, durationS }: { seed: string; durationS: number }) {
  return (
    <group>
      <Floor />
      <Table />
      <Lamps seed={seed} durationS={durationS} />
    </group>
  );
}
