import { useEffect, useMemo, useRef } from "react";
import { playExplosion } from "../audio/sfx";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rng } from "../core/rng";
import { makeCanvasTexture } from "./textures";
import { CRATE } from "./layout";

/** How long the blast lasts, in seconds. */
export const EXPLOSION_S = 1.7;

const FIRE = 170;
const SMOKE = 120;

/** Soft round puff used by both the flames and the dust. */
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

/** Flames and dust bursting out of the crate, plus a flash. Mounted when the bomb goes off. */
export function Explosion() {
  const tex = useMemo(puffTexture, []);
  const fire = useMemo(() => cloud(FIRE, "fire", 1.6, 0.25), []);
  const smoke = useMemo(() => cloud(SMOKE, "smoke", 0.7, 0.5), []);
  const fireMat = useRef<THREE.PointsMaterial>(null);
  const smokeMat = useRef<THREE.PointsMaterial>(null);
  const flash = useRef<THREE.PointLight>(null);
  const t0 = useRef<number | null>(null);
  const boomed = useRef(false);
  useEffect(() => {
    if (boomed.current) return; // effects run twice in development
    boomed.current = true;
    playExplosion();
  }, []);

  useFrame(({ clock }) => {
    t0.current ??= clock.elapsedTime;
    const t = clock.elapsedTime - t0.current;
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
    step(fire, 3.2, 0.9, (a, o) => {
      if (a < 0) return o.splice(0, 3, 0, 0, 0);
      const k = 0.55 * (1 - a) ** 1.5;
      o.splice(0, 3, 1.6 * k, (1.1 - a * 0.9) * k, Math.max(0, 0.5 - a) * k);
    });
    // Dust and smoke: grey-brown, darkening as it spreads.
    step(smoke, 1.6, EXPLOSION_S, (a, o) => {
      const v = a < 0 ? 0 : 0.32 - a * 0.18;
      o.splice(0, 3, v, v * 0.95, v * 0.88);
    });
    const p = Math.min(1, t / EXPLOSION_S);
    if (fireMat.current) fireMat.current.size = 0.35 + p * 0.6;
    if (smokeMat.current) {
      smokeMat.current.size = 0.6 + p * 1.4;
      smokeMat.current.opacity = Math.min(1, t * 6) * (1 - p) * 0.85;
    }
    if (flash.current) flash.current.intensity = 60 * Math.exp(-t * 5);
  });

  return (
    <group>
      <pointLight ref={flash} color="#ffb060" distance={6} decay={2} position={[0, 0.2, 0.3]} />
      <points geometry={smoke.geo} renderOrder={2}>
        <pointsMaterial ref={smokeMat} map={tex} vertexColors transparent depthWrite={false} sizeAttenuation />
      </points>
      <points geometry={fire.geo} renderOrder={3}>
        <pointsMaterial ref={fireMat} map={tex} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation toneMapped={false} />
      </points>
    </group>
  );
}
