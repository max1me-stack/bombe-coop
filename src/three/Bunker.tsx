import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rng } from "../core/rng";
import { playLampBuzz } from "../audio/sfx";
import { CRATE } from "./layout";
import { makeCanvasTexture } from "./textures";
import { Worn } from "./wear";

/**
 * The bunker around the crate, kept light on purpose: no walls, only a concrete floor that sinks
 * into the dark (the fog does the fading), a steel table and a hanging lamp. One procedural texture
 * pair for the floor, no extra shadow-casting light: the crate stays the brightest thing on screen.
 */

const TABLE_TOP = -CRATE.h / 2;
const FLOOR_Y = TABLE_TOP - 0.76;
/** Key light (unchanged from before the bunker: it lights the modules' faces). */
const KEY_POSITION: [number, number, number] = [1.2, 2.4, 1.6];
/** Hanging lamp above the table, a little behind the crate so it never hides a module. */
const LAMP: [number, number, number] = [-0.08, 0.92, -0.2];

/** Poured concrete floor: aggregate grain, trowel marks, cracks, oil stains, one expansion joint. */
function floorTextures() {
  const S = 1024;
  const rng = new Rng("bunker-floor");
  const height = document.createElement("canvas");
  height.width = height.height = S;
  const h = height.getContext("2d")!;
  h.fillStyle = "#808080";
  h.fillRect(0, 0, S, S);
  // Aggregate: small pits and bumps
  for (let i = 0; i < 26000; i++) {
    const v = rng.next();
    h.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.08 + v * 0.3})` : `rgba(255,255,255,${(v - 0.5) * 0.25})`;
    const r = 0.6 + rng.next() * 1.8;
    h.beginPath();
    h.arc(rng.next() * S, rng.next() * S, r, 0, Math.PI * 2);
    h.fill();
  }
  // Trowel sweeps
  for (let i = 0; i < 40; i++) {
    h.strokeStyle = `rgba(255,255,255,${0.02 + rng.next() * 0.04})`;
    h.lineWidth = 20 + rng.next() * 60;
    h.beginPath();
    const x = rng.next() * S;
    const y = rng.next() * S;
    h.arc(x, y, 120 + rng.next() * 200, rng.next() * 6, rng.next() * 6 + 1.2);
    h.stroke();
  }
  // Cracks
  for (let c = 0; c < 5; c++) {
    let x = rng.next() * S;
    let y = rng.next() * S;
    let a = rng.next() * Math.PI * 2;
    h.strokeStyle = "rgba(0,0,0,0.55)";
    h.lineWidth = 1.4;
    h.beginPath();
    h.moveTo(x, y);
    for (let k = 0; k < 40; k++) {
      a += (rng.next() - 0.5) * 0.9;
      x += Math.cos(a) * 7;
      y += Math.sin(a) * 7;
      h.lineTo(x, y);
    }
    h.stroke();
  }
  // Expansion joint across the tile
  h.fillStyle = "rgba(0,0,0,0.7)";
  h.fillRect(0, S / 2 - 3, S, 6);

  const map = makeCanvasTexture(S, S, (ctx) => {
    ctx.fillStyle = "#6a675f";
    ctx.fillRect(0, 0, S, S);
    // Colour follows the relief, softened
    ctx.globalAlpha = 0.55;
    ctx.globalCompositeOperation = "overlay";
    ctx.drawImage(height, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    // Oil and damp stains
    for (let i = 0; i < 18; i++) {
      const x = rng.next() * S;
      const y = rng.next() * S;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 40 + rng.next() * 150);
      g.addColorStop(0, `rgba(25,22,18,${0.15 + rng.next() * 0.25})`);
      g.addColorStop(1, "rgba(25,22,18,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - 200, y - 200, 400, 400);
    }
  });
  const bump = new THREE.CanvasTexture(height);
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(7, 7);
    t.anisotropy = 8;
  }
  bump.colorSpace = THREE.NoColorSpace;
  return { map, bump };
}

function Floor() {
  const { map, bump } = useMemo(floorTextures, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, 0]} receiveShadow>
      <planeGeometry args={[14, 14]} />
      <meshStandardMaterial map={map} bumpMap={bump} bumpScale={1.2} roughness={0.92} metalness={0} />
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
        {/* Enamel shade: dark green outside, white inside, rolled rim */}
        <mesh position={[0, -0.02, 0]}>
          <cylinderGeometry args={[0.03, 0.15, 0.1, 32, 1, true]} />
          <meshStandardMaterial color="#2c3a2a" roughness={0.35} metalness={0.15} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -0.02, 0]}>
          <cylinderGeometry args={[0.029, 0.149, 0.1, 32, 1, true]} />
          <meshStandardMaterial color="#e9e4d6" roughness={0.4} side={THREE.BackSide} emissive="#ffe2b0" emissiveIntensity={0.15} />
        </mesh>
        <mesh position={[0, -0.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.15, 0.004, 8, 40]} />
          <meshStandardMaterial color="#2c3a2a" roughness={0.35} metalness={0.15} />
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
