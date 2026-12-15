import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rng } from "../core/rng";
import { makeCanvasTexture } from "./textures";
import { CRATE } from "./layout";

/** How long the blast lasts, in seconds. */
export const EXPLOSION_S = 2.2;

const FIRE = 260;
const SMOKE = 180;

/** Dense billow for the smoke: opaque core, so a few puffs are enough to hide what is behind. */
function smokeTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,0.85)");
    g.addColorStop(0.8, "rgba(255,255,255,0.3)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/** Soft round puff used by the flames. */
function puffTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    // Very soft falloff: neighbouring puffs merge into one billowing mass instead of dots.
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.3, "rgba(255,255,255,0.5)");
    g.addColorStop(0.65, "rgba(255,255,255,0.15)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

interface Cloud {
  geo: THREE.BufferGeometry;
  start: Float32Array;
  vel: Float32Array;
  delay: Float32Array;
}

/** Particles born on the crate's surface, thrown outwards and upwards. */
function cloud(n: number, seed: string, speed: number, maxDelay: number): Cloud {
  const rng = new Rng(seed);
  const start = new Float32Array(n * 3);
  const vel = new Float32Array(n * 3);
  const delay = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = [(rng.next() - 0.5) * CRATE.w, (rng.next() - 0.5) * CRATE.h, (rng.next() - 0.5) * CRATE.d];
    // Push the point onto one face of the box.
    const axis = rng.int(0, 2);
    const half = [CRATE.w / 2, CRATE.h / 2, CRATE.d / 2][axis] ?? 0;
    p[axis] = (rng.next() < 0.5 ? -1 : 1) * half;
    const len = Math.hypot(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0) || 1;
    const s = speed * (0.4 + rng.next());
    for (let k = 0; k < 3; k++) {
      start[i * 3 + k] = p[k] ?? 0;
      vel[i * 3 + k] = ((p[k] ?? 0) / len) * s + (rng.next() - 0.5) * speed * 0.5;
    }
    vel[i * 3 + 1] = (vel[i * 3 + 1] ?? 0) + speed * 0.6 * rng.next(); // hot air rises
    delay[i] = rng.next() * maxDelay;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(start.slice(), 3));
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  return { geo, start, vel, delay };
}

/**
 * Flames and dust bursting out of the crate, plus a flash. Mounted with the scene (invisible until
 * `active`), so its shaders are compiled at start-up and the blast does not stall the first frames.
 */
export function Explosion({ active }: { active: boolean }) {
  const tex = useMemo(puffTexture, []);
  const smokeTex = useMemo(smokeTexture, []);
  const fire = useMemo(() => cloud(FIRE, "fire", 3, 0.2), []);
  const smoke = useMemo(() => cloud(SMOKE, "smoke", 1.3, 0.45), []);
  const fireMat = useRef<THREE.PointsMaterial>(null);
  const smokeMat = useRef<THREE.PointsMaterial>(null);
  const flash = useRef<THREE.PointLight>(null);
  const ball = useRef<THREE.Mesh>(null);
  const ballMat = useRef<THREE.MeshBasicMaterial>(null);
  const t0 = useRef<number | null>(null);

  useFrame(({ clock }) => {
    if (!active) return;
    t0.current ??= clock.elapsedTime;
    const t = clock.elapsedTime - t0.current;
    if (t > EXPLOSION_S + 0.5) return; // settled: the smoke stays as it is behind the report
    const step = (c: Cloud, drag: number, life: number, colour: (age: number, out: number[]) => void) => {
      const pos = c.geo.attributes.position as THREE.BufferAttribute;
      const col = c.geo.attributes.color as THREE.BufferAttribute;
      const rgb = [0, 0, 0];
      for (let i = 0; i < c.delay.length; i++) {
        const age = Math.max(0, t - (c.delay[i] ?? 0));
        // Fast at first, then slowed by the air.
        const d = (1 - Math.exp(-drag * age)) / drag;
        for (let k = 0; k < 3; k++) pos.array[i * 3 + k] = (c.start[i * 3 + k] ?? 0) + (c.vel[i * 3 + k] ?? 0) * d;
        colour(t < (c.delay[i] ?? 0) ? -1 : Math.min(1, age / life), rgb);
        col.array[i * 3] = rgb[0] ?? 0;
        col.array[i * 3 + 1] = rgb[1] ?? 0;
        col.array[i * 3 + 2] = rgb[2] ?? 0;
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
    };
    // Fire: white-yellow core, orange, then dark red embers that fade out (additive: black = invisible).
    step(fire, 2.2, 1.2, (a, o) => {
      if (a < 0) return o.splice(0, 3, 0, 0, 0);
      const k = 1.0 * (1 - a) ** 1.5;
      o.splice(0, 3, 1.6 * k, (1.1 - a * 0.9) * k, Math.max(0, 0.5 - a) * k);
    });
    // Dust and smoke: lit orange by the fire at first, then grey-brown, darkening as it spreads.
    step(smoke, 1.1, EXPLOSION_S, (a, o) => {
      if (a < 0) return o.splice(0, 3, 0, 0, 0);
      const glow = Math.max(0, 0.25 - a) * 2.4;
      const v = 0.09 - a * 0.07; // linear colour: ~0.33 then near black on screen
      o.splice(0, 3, v + glow * 0.9, v * 0.95 + glow * 0.4, v * 0.88 + glow * 0.1);
      return;
    });
    const p = Math.min(1, t / EXPLOSION_S);
    if (fireMat.current) fireMat.current.size = 0.5 + Math.min(1, t / 0.9) * 1.3;
    // Thick smoke at first, then it spreads and thins out: the wrecked crate shows through again.
    if (smokeMat.current) {
      smokeMat.current.size = 0.8 + p * 3.5;
      smokeMat.current.opacity = Math.min(0.95, t * 4) * (p < 0.55 ? 1 : 1 - (p - 0.55) * 1.2);
    }
    if (flash.current) flash.current.intensity = 400 * Math.exp(-t * 3.5);
    // Fireball: a white-hot core bursting out of the crate in the first few tenths of a second.
    if (ball.current && ballMat.current) {
      const b = Math.min(1, t / 0.45);
      ball.current.scale.setScalar(0.15 + (1 - (1 - b) ** 3) * 0.9);
      ballMat.current.opacity = (1 - b) ** 1.5;
    }
  });

  return (
    <group>
      <pointLight ref={flash} intensity={0} color="#ffb060" distance={8} decay={2} position={[0, 0.2, 0.3]} />
      <mesh ref={ball} renderOrder={4}>
        <sphereGeometry args={[1, 32, 20]} />
        <meshBasicMaterial ref={ballMat} opacity={0} color={[3, 2.2, 1.2]} side={THREE.DoubleSide} transparent depthWrite={false} depthTest={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <points geometry={smoke.geo} renderOrder={2} frustumCulled={false}>
        <pointsMaterial ref={smokeMat} opacity={0} map={smokeTex} vertexColors transparent depthWrite={false} sizeAttenuation />
      </points>
      <points geometry={fire.geo} renderOrder={3} frustumCulled={false}>
        <pointsMaterial ref={fireMat} map={tex} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation toneMapped={false} />
      </points>
    </group>
  );
}
