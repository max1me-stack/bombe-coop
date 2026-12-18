import { useMemo, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rng } from "../core/rng";
import { playLampBuzz } from "../audio/sfx";
import { CRATE } from "./layout";
import { makeCanvasTexture } from "./textures";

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
    t.repeat.set(7.3, 7.3);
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

/** Stainless steel: smooth, with a few fine scratches of every size, shape and direction. */
function brushedSteel() {
  const rng = new Rng("table-steel");
  const W = 1024;
  const H = 1024;
  const draw = (ctx: CanvasRenderingContext2D, base: number, mark: string) => {
    ctx.fillStyle = `rgb(${base},${base},${base})`;
    ctx.fillRect(0, 0, W, H);
    // Aluminium grain: fine short streaks along the length and a micro speckle, low contrast
    for (let i = 0; i < 14000; i++) {
      const v = rng.next();
      ctx.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.04 + v * 0.08})` : `rgba(${mark},${0.03 + (v - 0.5) * 0.1})`;
      ctx.fillRect(rng.next() * W, rng.next() * H, 6 + rng.next() * 40, 1);
    }
    for (let i = 0; i < 20000; i++) {
      ctx.fillStyle = rng.next() < 0.5 ? "rgba(0,0,0,0.08)" : `rgba(${mark},0.06)`;
      ctx.fillRect(rng.next() * W, rng.next() * H, 1, 1);
    }
    // Very faint large-scale unevenness
    for (let i = 0; i < 10; i++) {
      const x = rng.next() * W;
      const y = rng.next() * H;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 80 + rng.next() * 160);
      g.addColorStop(0, `rgba(${mark},0.05)`);
      g.addColorStop(1, `rgba(${mark},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - 250, y - 250, 500, 500);
    }
    // Scratches: straight, curved or hooked, short to long, any angle; spread over a grid of cells
    // so they never pile up, and kept off the edges so the tile has no seam.
    const cells = 7;
    for (let i = 0; i < cells * cells; i++) {
      if (rng.next() < 0.4) continue;
      let x = ((i % cells) + 0.2 + rng.next() * 0.6) * (W / cells);
      let y = (Math.floor(i / cells) + 0.2 + rng.next() * 0.6) * (H / cells);
      let a = rng.next() * Math.PI * 2;
      const steps = 3 + rng.int(0, 14);
      // Mostly straight, a gentle curve now and then
      const bend = (rng.next() - 0.5) * (rng.next() < 0.3 ? 0.06 : 0.015);
      ctx.strokeStyle = `rgba(${mark},${0.2 + rng.next() * 0.35})`;
      ctx.lineWidth = 0.5 + rng.next() * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < steps; k++) {
        a += bend + (rng.next() - 0.5) * 0.05;
        x += Math.cos(a) * 6;
        y += Math.sin(a) * 6;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  };
  const map = makeCanvasTexture(W, H, (ctx) => draw(ctx, 200, "255,255,255"));
  const rough = makeCanvasTexture(W, H, (ctx) => draw(ctx, 140, "220,220,220"));
  rough.colorSpace = THREE.NoColorSpace;
  for (const tex of [map, rough]) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
  }
  return { map, rough };
}

function Steel({ repeat = [1, 1] }: { repeat?: [number, number] }) {
  const base = useMemo(brushedSteel, []);
  const tex = useMemo(() => {
    const map = base.map.clone();
    const rough = base.rough.clone();
    for (const x of [map, rough]) x.repeat.set(repeat[0], repeat[1]);
    return { map, rough };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, repeat[0], repeat[1]]);
  return <meshStandardMaterial color="#565a5c" map={tex.map} roughnessMap={tex.rough} bumpMap={tex.map} bumpScale={0.35} roughness={1} metalness={0.75} envMapIntensity={0.6} />;
}

/** Stainless steel table under the crate: pressed top with a folded lip, angle-iron frame, braced legs, feet. */
function Table() {
  const top = { w: 1.5, d: 0.95, t: 0.035 };
    const legH = TABLE_TOP - top.t - FLOOR_Y;
  const legX = top.w / 2 - 0.07;
  const legZ = top.d / 2 - 0.07;
  const apronY = TABLE_TOP - top.t - 0.04;
  const braceY = FLOOR_Y + 0.14;
  return (
    <group>
      {/* Rounded edges catch a line of light, so the outline of the top shows from every angle */}
      <RoundedBox args={[top.w, top.t, top.d]} radius={0.008} smoothness={4} position={[0, TABLE_TOP - top.t / 2, 0]} receiveShadow castShadow>
        <Steel />
      </RoundedBox>
      {/* Folded lip under the edge of the top */}
      {[-1, 1].map((s) => (
        <mesh key={`lz${s}`} position={[0, TABLE_TOP - top.t - 0.006, s * (top.d / 2 - 0.004)]} castShadow>
          <boxGeometry args={[top.w, 0.012, 0.008]} />
          <Steel />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`lx${s}`} position={[s * (top.w / 2 - 0.004), TABLE_TOP - top.t - 0.006, 0]} castShadow>
          <boxGeometry args={[0.008, 0.012, top.d]} />
          <Steel />
        </mesh>
      ))}
      {/* Angle-iron apron under the top */}
      {[-1, 1].map((s) => (
        <mesh key={`az${s}`} position={[0, apronY, s * legZ]} castShadow>
          <boxGeometry args={[legX * 2, 0.06, 0.006]} />
          <Steel />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`ax${s}`} position={[s * legX, apronY, 0]} castShadow>
          <boxGeometry args={[0.006, 0.06, legZ * 2]} />
          <Steel />
        </mesh>
      ))}
      {/* Legs: angle iron (two flanges), bolts at the apron, rubber feet */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <group key={`${sx}${sz}`} position={[sx * legX, FLOOR_Y + legH / 2, sz * legZ]}>
            <mesh position={[sx * 0.016, 0, 0]} castShadow>
              <boxGeometry args={[0.004, legH, 0.036]} />
              <Steel />
            </mesh>
            <mesh position={[0, 0, sz * 0.016]} castShadow>
              <boxGeometry args={[0.036, legH, 0.004]} />
              <Steel />
            </mesh>
            {[-0.012, 0.012].map((dy) => (
              <mesh key={dy} position={[-sx * 0.006, apronY - (FLOOR_Y + legH / 2) + dy, sz * 0.0195]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.0045, 0.0045, 0.004, 6]} />
                <meshStandardMaterial color="#2b2b28" metalness={0.7} roughness={0.45} />
              </mesh>
            ))}
            <mesh position={[0, -legH / 2 + 0.008, 0]}>
              <cylinderGeometry args={[0.022, 0.025, 0.016, 12]} />
              <meshStandardMaterial color="#151514" roughness={0.9} />
            </mesh>
          </group>
        )),
      )}
      {/* Low cross braces between the legs, on the short sides */}
      {[-1, 1].map((s) => (
        <mesh key={`b${s}`} position={[s * legX, braceY, 0]} castShadow>
          <boxGeometry args={[0.025, 0.025, legZ * 2]} />
          <Steel />
        </mesh>
      ))}
      <mesh position={[0, braceY, 0]} castShadow>
        <boxGeometry args={[legX * 2, 0.02, 0.02]} />
        <Steel />
      </mesh>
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
  const inner = useRef<THREE.MeshBasicMaterial>(null);
  const bulbGeometry = useMemo(() => {
    const pts = [
      [0.0098, -0.011],
      [0.0102, -0.018],
      [0.014, -0.026],
      [0.021, -0.034],
      [0.0255, -0.044],
      [0.025, -0.053],
      [0.019, -0.061],
      [0.009, -0.0655],
      [0, -0.0665],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(pts, 24);
  }, []);
  // White enamel inside the shade, lit by the bulb: bright near the socket, dimmer towards the rim,
  // so the bulb stands out against it instead of everything washing out to white.
  const innerGlow = useMemo(() => {
    const tex = makeCanvasTexture(4, 128, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, "#b8ab92");
      g.addColorStop(0.5, "#7d725f");
      g.addColorStop(1, "#4a4438");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 4, 128);
    });
    return tex;
  }, []);
  const flickers = useMemo(() => lampFlickers(seed, durationS), [seed, durationS]);
  const played = useRef(new Set<number>());
  const KEY = 28;
  const GLOW = 0.6;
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
    if (bulb.current) bulb.current.emissiveIntensity = 1.6 * k;
    if (inner.current) inner.current.color.setScalar(0.15 + 0.85 * k);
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
        {/* Enamel shade: black outside, white inside, rolled rim, closed at the top around the socket */}
        <mesh position={[0, 0.0302, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.031, 32]} />
          <meshStandardMaterial color="#0e0e0e" roughness={0.75} metalness={0.1} envMapIntensity={0.3} />
        </mesh>
        <mesh position={[0, 0.029, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.03, 32]} />
          <meshBasicMaterial color="#b8ab92" />
        </mesh>
        <mesh position={[0, -0.02, 0]}>
          <cylinderGeometry args={[0.03, 0.15, 0.1, 32, 1, true]} />
          <meshStandardMaterial color="#0e0e0e" roughness={0.75} metalness={0.1} envMapIntensity={0.3} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -0.02, 0]}>
          <cylinderGeometry args={[0.027, 0.143, 0.097, 32, 1, true]} />
          <meshBasicMaterial ref={inner} map={innerGlow} side={THREE.BackSide} />
        </mesh>
        <mesh position={[0, -0.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.15, 0.004, 8, 40]} />
          <meshStandardMaterial color="#0e0e0e" roughness={0.75} metalness={0.1} envMapIntensity={0.3} />
        </mesh>
        {/* Screw cap under the socket: threaded metal, black glass insulator at the tip */}
        <mesh position={[0, 0.002, 0]}>
          <cylinderGeometry args={[0.0105, 0.0105, 0.026, 20]} />
          <meshStandardMaterial color="#a39a86" metalness={0.85} roughness={0.35} />
        </mesh>
        {[-0.006, 0, 0.006].map((dy) => (
          <mesh key={dy} position={[0, 0.002 + dy, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.0105, 0.0016, 6, 20]} />
            <meshStandardMaterial color="#a39a86" metalness={0.85} roughness={0.35} />
          </mesh>
        ))}
        {/* Glass bulb: pear shape with a neck going into the cap */}
        <mesh geometry={bulbGeometry}>
          <meshStandardMaterial ref={bulb} color="#fff4dc" emissive="#ffd9a0" emissiveIntensity={1.6} roughness={0.2} side={THREE.DoubleSide} />
        </mesh>
        {/* Warm pool of light on the lid and the table, no shadow (cheap) */}
        <pointLight ref={glow} position={[0, -0.1, 0]} intensity={GLOW} distance={2.2} decay={2} color="#ffd29a" />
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
