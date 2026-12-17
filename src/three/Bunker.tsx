import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rng } from "../core/rng";
import { playLampBuzz } from "../audio/sfx";
import { CRATE } from "./layout";
import { makeCanvasTexture, makeWornStencil } from "./textures";
import { Worn } from "./wear";

/**
 * The bunker around the crate, kept light on purpose: one inside-out box for the room, one table,
 * a few flat props, all sharing two small procedural textures. Nothing here casts a shadow except
 * the table (on the floor), and the fog swallows the walls, so the crate stays the brightest thing.
 */

const TABLE_TOP = -CRATE.h / 2;
const FLOOR_Y = TABLE_TOP - 0.76;
const ROOM = { w: 6.6, h: 3.4, d: 6.6 };
export const LAMP_POSITION: [number, number, number] = [1.2, 2.4, 1.6];

/** Poured concrete: grey grain, shuttering lines, damp stains low down. */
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
    // Shuttering board joints
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(0, y + (rng.next() - 0.5) * 2, 512, 2);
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

function Room() {
  const walls = useMemo(() => {
    const t = concreteTexture();
    t.repeat.set(4, 2);
    return t;
  }, []);
  const floor = useMemo(() => {
    const t = concreteTexture();
    t.repeat.set(5, 5);
    return t;
  }, []);
  const sign = useMemo(() => makeWornStencil("ABRI 4 — SECTION D", { width: 1024, height: 160, color: "rgba(205,196,170,0.7)", seed: "abri" }), []);
  const cy = FLOOR_Y + ROOM.h / 2;
  return (
    <group>
      {/* Walls and ceiling: one box seen from inside */}
      <mesh position={[0, cy, 0]}>
        <boxGeometry args={[ROOM.w, ROOM.h, ROOM.d]} />
        <meshStandardMaterial map={walls} color="#8a877e" roughness={0.95} side={THREE.BackSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y + 0.001, 0]} receiveShadow>
        <planeGeometry args={[ROOM.w, ROOM.d]} />
        <meshStandardMaterial map={floor} color="#6f6c64" roughness={0.9} />
      </mesh>
      {/* Stencilled sign and a conduit along the back wall */}
      <mesh position={[-0.6, FLOOR_Y + 2.1, -ROOM.d / 2 + 0.01]}>
        <planeGeometry args={[1.6, 0.25]} />
        <meshStandardMaterial map={sign} transparent roughness={0.9} />
      </mesh>
      <mesh position={[0, FLOOR_Y + 2.55, -ROOM.d / 2 + 0.06]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.03, ROOM.w, 10]} />
        <Worn kind="metal" color="#4a4d47" seed="conduit" metalness={0.6} roughness={0.55} />
      </mesh>
      {/* Lamp cable from the ceiling */}
      <mesh position={[LAMP_POSITION[0], (LAMP_POSITION[1] + FLOOR_Y + ROOM.h) / 2 + 0.1, LAMP_POSITION[2]]}>
        <cylinderGeometry args={[0.004, 0.004, FLOOR_Y + ROOM.h - LAMP_POSITION[1], 6]} />
        <meshStandardMaterial color="#111" roughness={0.8} />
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

/** When the lamp flickers (seconds since the scene appeared): 2 or 3 times, spread over the game. */
export function lampFlickers(seed: string, durationS: number): Array<{ at: number; len: number }> {
  const rng = new Rng(`lamp:${seed}`);
  const n = rng.int(2, 3);
  const from = 40;
  const to = Math.max(from + 30, durationS - 25);
  const span = (to - from) / n;
  // One per stretch of the game, never two close together.
  return Array.from({ length: n }, (_, i) => ({ at: from + span * i + rng.next() * span * 0.7, len: 0.5 + rng.next() * 0.5 }));
}

/**
 * Enamel lamp hanging above the table: the scene's key light. It buzzes and flickers two or three
 * times per game, at moments drawn from the game code (same moments for both players' screens).
 */
function Lamp({ seed, durationS }: { seed: string; durationS: number }) {
  const light = useRef<THREE.SpotLight>(null);
  const bulb = useRef<THREE.MeshStandardMaterial>(null);
  const shade = useRef<THREE.Group>(null);
  const flickers = useMemo(() => lampFlickers(seed, durationS).map((f, i) => ({ ...f, pattern: new Rng(`${seed}:f${i}`) })), [seed, durationS]);
  const played = useRef(new Set<number>());
  const base = 28;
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
      // Fast irregular dips, deterministic per frame bucket.
      const bucket = Math.floor(u * 22);
      const r = new Rng(`${f.pattern.seed}:${bucket}`).next();
      k = r < 0.45 ? 0.08 + r * 0.4 : 1;
    });
    if (light.current) light.current.intensity = base * k;
    if (bulb.current) bulb.current.emissiveIntensity = 3 * k;
  });
  const look = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(...LAMP_POSITION);
    o.lookAt(0, 0, 0);
    return o.quaternion.clone();
  }, []);
  return (
    <group>
      <spotLight
        ref={light}
        position={LAMP_POSITION}
        angle={0.55}
        penumbra={0.6}
        intensity={base}
        color="#ffdcae"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0001}
        shadow-normalBias={0.0015}
        shadow-camera-near={1}
        shadow-camera-far={6}
      />
      <group ref={shade} position={LAMP_POSITION} quaternion={look}>
        {/* After lookAt the group's +z points at the crate: the wide end of the shade faces it */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.04]}>
          <cylinderGeometry args={[0.05, 0.17, 0.12, 24, 1, true]} />
          <meshStandardMaterial color="#2f3a2c" side={THREE.DoubleSide} roughness={0.5} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.03]}>
          <sphereGeometry args={[0.035, 16, 12]} />
          <meshStandardMaterial ref={bulb} color="#fff2d0" emissive="#ffd9a0" emissiveIntensity={3} />
        </mesh>
      </group>
    </group>
  );
}

export function Bunker({ seed, durationS }: { seed: string; durationS: number }) {
  return (
    <group>
      <Room />
      <Table />
      <Lamp seed={seed} durationS={durationS} />
    </group>
  );
}
