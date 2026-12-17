import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ease } from "../modules/view";
import { MONO_FONT, makeCanvasTexture } from "./textures";
import { Rng } from "../core/rng";
import { Screw, Worn } from "./wear";

/**
 * Digits 0-9 around a drum, one tenth of the circumference each: cream paint on a dark lacquered
 * wheel, as on a mechanical counter. The paint is slightly uneven and chipped, the lacquer has
 * fine turning marks, and a bump map gives the paint a little thickness so it catches the light.
 */
let drumTextures: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null = null;
function digitsTextures() {
  if (!drumTextures) {
    const C = 256;
    const W = C * 10;
    const H = 384;
    const rng = new Rng("drum-paint");
    const glyphs = (ctx: CanvasRenderingContext2D, color: string) => {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `bold 236px ${MONO_FONT}`;
      for (let d = 0; d < 10; d++) {
        ctx.save();
        // Drawn on its side: once the drum lies along x, the glyph stands upright. Each wheel was
        // printed by hand: a hair off centre, never quite square.
        ctx.translate(d * C + C / 2 + (rng.next() - 0.5) * 6, H / 2 + (rng.next() - 0.5) * 6);
        ctx.rotate(Math.PI / 2 + (rng.next() - 0.5) * 0.03);
        ctx.fillStyle = color;
        ctx.fillText(String(d), 0, 10);
        ctx.restore();
      }
    };
    const paint = document.createElement("canvas");
    paint.width = W;
    paint.height = H;
    const pctx = paint.getContext("2d")!;
    glyphs(pctx, "#fff");
    // Worn paint: small chips and thin spots taken out of the digits.
    pctx.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 900; i++) {
      pctx.fillStyle = `rgba(0,0,0,${0.25 + rng.next() * 0.6})`;
      pctx.beginPath();
      pctx.arc(rng.next() * W, rng.next() * H, 0.8 + rng.next() * 2.6, 0, Math.PI * 2);
      pctx.fill();
    }
    const map = makeCanvasTexture(W, H, (ctx) => {
      ctx.fillStyle = "#17171a";
      ctx.fillRect(0, 0, W, H);
      // Turning marks around the wheel (horizontal in the texture = around the drum)
      for (let i = 0; i < 260; i++) {
        const v = rng.next() * 0.06;
        ctx.fillStyle = rng.next() < 0.5 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${v * 2})`;
        ctx.fillRect(0, rng.next() * H, W, 1 + rng.next() * 2);
      }
      // Paint: soft edge, warm cream, a little grime in the counters of the glyphs
      ctx.save();
      ctx.shadowColor = "rgba(236,226,200,0.55)";
      ctx.shadowBlur = 3;
      ctx.globalAlpha = 0.94;
      ctx.drawImage(paint, 0, 0);
      ctx.restore();
      ctx.globalCompositeOperation = "multiply";
      for (let i = 0; i < 120; i++) {
        const x = rng.next() * W;
        const y = rng.next() * H;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 20 + rng.next() * 40);
        g.addColorStop(0, `rgba(150,135,105,${0.25 + rng.next() * 0.3})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - 60, y - 60, 120, 120);
      }
      ctx.globalCompositeOperation = "source-over";
    });
    map.anisotropy = 16;
    const bump = makeCanvasTexture(W, H, (ctx) => {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
      ctx.filter = "blur(1.5px)";
      ctx.drawImage(paint, 0, 0);
      ctx.filter = "none";
    });
    bump.colorSpace = THREE.NoColorSpace;
    drumTextures = { map, bump };
  }
  return drumTextures;
}

const angleOf = (d: number) => -((d + 0.5) / 10) * Math.PI * 2;

/** Shadow cast by the bezel lips on the drums: dark at the top and bottom of the window. */
let shadeTexture: THREE.CanvasTexture | null = null;
function windowShade() {
  if (!shadeTexture) {
    shadeTexture = makeCanvasTexture(8, 128, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, "rgba(0,0,0,0.8)");
      g.addColorStop(0.16, "rgba(0,0,0,0)");
      g.addColorStop(0.84, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.8)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 8, 128);
    });
  }
  return shadeTexture;
}

/** Rounded rectangle path (for the housing and its windows). */
export function roundedRect(x: number, y: number, w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Window glass: almost clear, with two soft diagonal reflections and a faint edge. */
let glass: THREE.CanvasTexture | null = null;
function glassTexture() {
  if (!glass) {
    glass = makeCanvasTexture(128, 256, (ctx) => {
      ctx.fillStyle = "rgba(210,225,222,0.06)";
      ctx.fillRect(0, 0, 128, 256);
      const streak = (x0: number, width: number, a: number) => {
        const g = ctx.createLinearGradient(x0, 0, x0 + width, 0);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, `rgba(255,255,255,${a})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.save();
        ctx.transform(1, 0, -0.45, 1, 0, 0);
        ctx.fillStyle = g;
        ctx.fillRect(x0, 0, width, 256);
        ctx.restore();
      };
      streak(30, 34, 0.1);
      streak(92, 14, 0.07);
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 124, 252);
    });
  }
  return glass;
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
  const { map, bump } = useMemo(digitsTextures, []);
  return (
    <group position={[x, 0, z]} rotation={[0, 0, Math.PI / 2]}>
      <mesh ref={ref} rotation={[0, cur.current, 0]}>
        <cylinderGeometry args={[r, r, w, 48]} />
        <meshStandardMaterial map={map} bumpMap={bump} bumpScale={0.6} roughness={0.88} metalness={0} envMapIntensity={0.25} />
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
  const frameGeometry = useMemo(() => {
    const bevel = Math.min(0.0012, frame * 0.3);
    const ow = outerW - bevel * 2;
    const oh = outerH - bevel * 2;
    const shape = roundedRect(-ow / 2, -oh / 2, ow, oh, Math.min(0.003, oh * 0.2));
    for (let i = 0; i < n; i++) {
      const x = -winW / 2 + i * (w + gap);
      // Windows a hair larger than the drums, drawn clockwise as holes.
      // The margin stays well under half the gap: windows that touch break the triangulation.
      const m = Math.min(bevel, gap * 0.25);
      shape.holes.push(roundedRect(x - m, -winH / 2 - m, w + m * 2, winH + m * 2, 0.0008));
    }
    const g = new THREE.ExtrudeGeometry(shape, { depth: D - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, bevel);
    return g;
  }, [n, outerW, outerH, winW, winH, w, gap, D, frame]);
  const lugGeometry = useMemo(() => {
    // Along +x: from inside the housing to the screw, half-round around it.
    const x0 = outerW / 2 - 0.002;
    const xs = outerW / 2 + h * 0.3;
    const hw = h * 0.3;
    const s = new THREE.Shape();
    s.moveTo(x0, -hw);
    s.lineTo(xs, -hw);
    s.absarc(xs, 0, hw, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(x0, hw);
    s.lineTo(x0, -hw);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.0008, bevelEnabled: true, bevelThickness: 0.0002, bevelSize: 0.0002, bevelSegments: 1, curveSegments: 16 });
    g.translate(0, 0, 0.0002);
    return g;
  }, [outerW, h]);
  return (
    <group position={position}>
      <mesh position={[0, 0, 0.0004]}>
        <planeGeometry args={[winW, winH]} />
        <meshStandardMaterial color="#050505" roughness={0.9} />
      </mesh>
      {Array.from(value).map((c, i) => (
        <Drum key={i} digit={Number(c) || 0} x={-winW / 2 + w / 2 + i * (w + gap)} r={r} w={w * 0.94} z={drumZ} />
      ))}
      {/* Housing: one cast block with a window per drum, edges bevelled */}
      <mesh geometry={frameGeometry} castShadow receiveShadow>
        {bezel}
      </mesh>
      {Array.from(value).map((_, i) => {
        const x = -winW / 2 + w / 2 + i * (w + gap);
        return (
          <group key={`w${i}`} position={[x, 0, 0]}>
            {/* Shadow of the window lips on the drum */}
            <mesh position={[0, 0, D - 0.0009]}>
              <planeGeometry args={[w, winH]} />
              <meshBasicMaterial map={windowShade()} transparent depthWrite={false} />
            </mesh>
            {/* Glass with its reflections */}
            <mesh position={[0, 0, D - 0.0003]}>
              <planeGeometry args={[w, winH]} />
              <meshBasicMaterial map={glassTexture()} transparent depthWrite={false} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
      {label && (
        <mesh position={[0, -outerH / 2 - h * 0.36, 0.0003]}>
          <planeGeometry args={[outerW * 1.4, h * 0.5]} />
          <meshStandardMaterial map={label} transparent roughness={0.8} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      )}
      {/* Fixing lugs: straight end under the housing, rounded end around each screw */}
      {[-1, 1].map((k) => (
        <mesh key={`lug${k}`} geometry={lugGeometry} rotation={[0, 0, k > 0 ? 0 : Math.PI]} castShadow receiveShadow>
          {bezel}
        </mesh>
      ))}
      <Screw position={[-outerW / 2 - h * 0.3, 0, 0.0014]} size={h * 0.34} />
      <Screw position={[outerW / 2 + h * 0.3, 0, 0.0014]} size={h * 0.34} />
    </group>
  );
}
