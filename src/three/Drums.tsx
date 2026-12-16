import { useMemo, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ease } from "../modules/view";
import { MONO_FONT, makeCanvasTexture } from "./textures";
import { Screw, Worn } from "./wear";

/** Digits 0-9 around a drum, one tenth of the circumference each, painted white on black. */
let drumTexture: THREE.CanvasTexture | null = null;
function digitsTexture() {
  if (!drumTexture) {
    // High resolution: the digits are seen from close up when zoomed on a module.
    const C = 256;
    drumTexture = makeCanvasTexture(C * 10, 384, (ctx) => {
      ctx.fillStyle = "#121212";
      ctx.fillRect(0, 0, C * 10, 384);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `bold 250px ${MONO_FONT}`;
      for (let d = 0; d < 10; d++) {
        ctx.save();
        // Drawn on its side: once the drum lies along x, the glyph stands upright.
        ctx.translate(d * C + C / 2, 192);
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = "#ece6d6";
        ctx.fillText(String(d), 0, 12);
        ctx.restore();
        // Thin rule between digits, as on a printed drum
        ctx.fillStyle = "rgba(255,255,255,0.07)";
        ctx.fillRect(d * C, 0, 3, 384);
      }
    });
    drumTexture.anisotropy = 16;
  }
  return drumTexture;
}

const angleOf = (d: number) => -((d + 0.5) / 10) * Math.PI * 2;

/** Shadow cast by the bezel lips on the drums: dark at the top and bottom of the window. */
let shadeTexture: THREE.CanvasTexture | null = null;
function windowShade() {
  if (!shadeTexture) {
    shadeTexture = makeCanvasTexture(8, 128, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, "rgba(0,0,0,0.85)");
      g.addColorStop(0.3, "rgba(0,0,0,0)");
      g.addColorStop(0.7, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.85)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 8, 128);
    });
  }
  return shadeTexture;
}

/** One drum: eases to its digit the short way round, like a real counter rolling over. */
function Drum({ digit, x, r, w, z }: { digit: number; x: number; r: number; w: number; z: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const cur = useRef(angleOf(digit));
  useFrame((_, dt) => {
    if (!ref.current) return;
    let target = angleOf(digit);
    while (target - cur.current > Math.PI) target -= Math.PI * 2;
    while (target - cur.current < -Math.PI) target += Math.PI * 2;
    cur.current += (target - cur.current) * ease(14, dt);
    ref.current.rotation.y = cur.current;
  });
  const map = useMemo(digitsTexture, []);
  return (
    <group position={[x, 0, z]} rotation={[0, 0, Math.PI / 2]}>
      <mesh ref={ref} rotation={[0, cur.current, 0]}>
        <cylinderGeometry args={[r, r, w, 48]} />
        <meshStandardMaterial map={map} roughness={0.45} metalness={0.05} />
      </mesh>
      {/* Hub discs on each side, as on a real counter wheel */}
      {[-1, 1].map((k) => (
        <mesh key={k} position={[0, (k * w) / 2, 0]}>
          <cylinderGeometry args={[r * 0.96, r * 0.96, w * 0.06, 48]} />
          <meshStandardMaterial color="#8a877f" metalness={0.8} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Mechanical drum counter in a raised housing: the drums turn behind a deep window, their
 * curvature and the neighbouring digits visible above and below. `value` is a string of digits
 * (one drum each). `h` = height of one digit in metres.
 */
export function Drums({ value, position, h = 0.016, label }: { value: string; position: [number, number, number]; h?: number; label?: THREE.Texture }) {
  const n = value.length;
  const w = h * 0.72;
  const gap = h * 0.16;
  // One digit per tenth of the circumference.
  const r = ((h * 10) / (2 * Math.PI)) * 0.95;
  const winW = n * w + (n - 1) * gap;
  // The window shows a little of the digits before and after, rolling away.
  const winH = h * 1.45;
  const frame = h * 0.34;
  /** Depth of the housing in front of the plate. */
  const D = h * 0.75;
  const drumZ = D - 0.0012 - r;
  // The drums rise above the plate up to |y| = reach: the top and bottom walls must cover that.
  const reach = Math.sqrt(Math.max(0, r * r - drumZ * drumZ));
  const frameV = Math.max(frame, reach - winH / 2 + 0.001);
  const outerW = winW + frame * 2;
  const outerH = winH + frameV * 2;
  const bezel = <Worn kind="metal" color="#2c2d2b" seed={`drums${position.join()}`} metalness={0.75} roughness={0.45} />;
  return (
    <group position={position}>
      <mesh position={[0, 0, 0.0004]}>
        <planeGeometry args={[winW, winH]} />
        <meshStandardMaterial color="#050505" roughness={0.9} />
      </mesh>
      {Array.from(value).map((c, i) => (
        <Drum key={i} digit={Number(c) || 0} x={-winW / 2 + w / 2 + i * (w + gap)} r={r} w={w * 0.94} z={drumZ} />
      ))}
      {/* Housing: four thick walls around the window, chamfered by rounded edges */}
      {[
        [0, (winH + frameV) / 2, outerW, frameV],
        [0, -(winH + frameV) / 2, outerW, frameV],
        [-(winW + frame) / 2, 0, frame, winH],
        [(winW + frame) / 2, 0, frame, winH],
      ].map(([x, y, bw, bh], i) => (
        <RoundedBox key={i} args={[bw!, bh!, D]} radius={Math.min(0.0012, bh! / 3, bw! / 3)} smoothness={3} position={[x!, y!, D / 2]} castShadow receiveShadow>
          {bezel}
        </RoundedBox>
      ))}
      {/* Separators between drums, full depth */}
      {Array.from({ length: n - 1 }, (_, i) => (
        <mesh key={`s${i}`} position={[-winW / 2 + (i + 1) * (w + gap) - gap / 2, 0, D / 2 - 0.0004]}>
          <boxGeometry args={[gap * 0.8, winH, D - 0.0008]} />
          {bezel}
        </mesh>
      ))}
      {/* Shadow of the lips on the drums */}
      <mesh position={[0, 0, D - 0.0009]}>
        <planeGeometry args={[winW, winH]} />
        <meshBasicMaterial map={windowShade()} transparent depthWrite={false} />
      </mesh>
      {/* Glass, flush with the housing */}
      <mesh position={[0, 0, D - 0.0004]}>
        <planeGeometry args={[winW, winH]} />
        <meshPhysicalMaterial transparent opacity={0.1} roughness={0.05} metalness={0} clearcoat={1} color="#dfe8e6" depthWrite={false} />
      </mesh>
      {label && (
        <mesh position={[0, -outerH / 2 - h * 0.36, 0.0003]}>
          <planeGeometry args={[outerW * 1.4, h * 0.5]} />
          <meshStandardMaterial map={label} transparent roughness={0.8} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      )}
      <Screw position={[-outerW / 2 - h * 0.3, 0, 0.001]} size={h * 0.34} />
      <Screw position={[outerW / 2 + h * 0.3, 0, 0.001]} size={h * 0.34} />
    </group>
  );
}
