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

/** Poured concrete: grey grain, shuttering lines, damp stains. */
function concreteTexture() {
  const rng = new Rng("bunker-concrete");
  const t = makeCanvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = "#5d5b55";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) {
      const v = rng.next();
      ctx.fillStyle = v < 0.5 ? `rgba(0,0,0,${v * 0.12})` : `rgba(255,255,255,${(v - 0.5) * 0.08})`;
      ctx.fillRect(rng.next() * 512, rng.next() * 512, 1 + rng.next() * 3, 1 + rng.next() * 3);
    }
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(0, y + (rng.next() - 0.5) * 2, 512, 2);
    }
    // Aggregate pits, a few hairline cracks
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.15 + rng.next() * 0.35})`;
      ctx.beginPath();
      ctx.arc(rng.next() * 512, rng.next() * 512, 0.5 + rng.next() * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let c = 0; c < 3; c++) {
      let x = rng.next() * 512;
      let y = rng.next() * 512;
      let a = rng.next() * Math.PI * 2;
      ctx.strokeStyle = "rgba(0,0,0,0.4)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 24; k++) {
        a += (rng.next() - 0.5) * 0.9;
        x += Math.cos(a) * 5;
        y += Math.sin(a) * 5;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const x = rng.next() * 512;
      const y = rng.next() * 512;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 30 + rng.next() * 70);
      g.addColorStop(0, `rgba(30,28,22,${0.12 + rng.next() * 0.15})`);
      g.addColorStop(1, "rgba(30,28,22,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - 100, y - 100, 200, 200);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Circular fade: opaque under the table, then a long smooth fall-off into the dark (no visible edge). */
function haloTexture() {
  const t = makeCanvasTexture(512, 512, (ctx) => {
    const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
    // Smoothstep sampled finely, so the eye never catches a ring.
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const x = Math.min(1, Math.max(0, (u - 0.12) / 0.88));
      const v = 1 - x * x * (3 - 2 * x);
      const c = Math.round(255 * v * v);
      g.addColorStop(u, `rgb(${c},${c},${c})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const FLOOR_SIZE = 12;

function Floor() {
  const map = useMemo(() => {
    const t = concreteTexture();
    t.repeat.set(9, 9);
    return t;
  }, []);
  const halo = useMemo(haloTexture, []);
  return (
    // The halo is the floor's own alpha: a round pool of floor around the crate, whatever the
    // camera angle (unlike the fog, which follows the camera).
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, 0]} receiveShadow>
      <planeGeometry args={[FLOOR_SIZE, FLOOR_SIZE]} />
      <meshStandardMaterial map={map} bumpMap={map} bumpScale={0.8} alphaMap={halo} transparent depthWrite={false} color="#6f6c64" roughness={0.9} />
    </mesh>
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
