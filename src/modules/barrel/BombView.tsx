import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { playLever, playToggle } from "../../audio/sfx";
import { MONO_FONT, makeCanvasTexture, makeWornStencil } from "../../three/textures";
import { RCyl, Screw, Worn } from "../../three/wear";
import { ease, frameStep, hoverProps, onPart, type BombViewProps } from "../view";
import { CHAMBERS, ROMAN, type BarrelAction, type BarrelState, type Detonator } from "./logic";

const CENTER: [number, number] = [-0.012, 0.022];
const BARREL_R = 0.066;
const BARREL_DEPTH = 0.022;
const RING = 0.04;
const HOLE_R = 0.0145;
const HEAD_R = 0.0118;
const STEP = Math.PI / 3;
/** Chamber i sits at this angle in the barrel's own frame (I at the top, then clockwise). */
const chamberAngle = (i: number) => Math.PI / 2 - i * STEP;
const LOUPE: [number, number] = [CENTER[0], CENTER[1] + RING];
const LEVER_X = 0.103;
const TRAY_Y = -0.088;

/** Barrel face: chamber mouths and engraved Roman numerals, turning with the barrel. */
function faceTexture() {
  return makeCanvasTexture(512, 512, (ctx) => {
    const c = 256;
    const g = ctx.createRadialGradient(c - 60, c - 80, 40, c, c, 256);
    g.addColorStop(0, "#7d7f80");
    g.addColorStop(1, "#4b4d4f");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c, c, 256, 0, Math.PI * 2);
    ctx.fill();
    // Machining rings
    for (let r = 20; r < 256; r += 3) {
      ctx.strokeStyle = `rgba(255,255,255,${0.02 + ((r * 13) % 7) / 300})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const px = (256 / BARREL_R) * RING;
    for (let i = 0; i < CHAMBERS; i++) {
      const a = -chamberAngle(i); // canvas y points down
      const x = c + Math.cos(a) * px;
      const y = c + Math.sin(a) * px;
      // Chamber mouth: chamfer then the dark bore.
      ctx.fillStyle = "#2c2d2e";
      ctx.beginPath();
      ctx.arc(x, y, (256 / BARREL_R) * (HOLE_R + 0.0018), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0a0a0a";
      ctx.beginPath();
      ctx.arc(x, y, (256 / BARREL_R) * HOLE_R, 0, Math.PI * 2);
      ctx.fill();
      // Engraved numeral, outward of the chamber, upright when the chamber is under the loupe.
      ctx.save();
      const nr = 228;
      ctx.translate(c + Math.cos(a) * nr, c + Math.sin(a) * nr);
      ctx.rotate(a + Math.PI / 2);
      ctx.font = `bold 34px ${MONO_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.fillText(ROMAN[i]!, 1, 2);
      ctx.fillStyle = "#e4dfd2";
      ctx.fillText(ROMAN[i]!, 0, 0);
      ctx.restore();
    }
    // Hub
    ctx.fillStyle = "#3a3b3c";
    ctx.beginPath();
    ctx.arc(c, c, 34, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Notched (gear-like) head, extruded once. */
let notchedGeo: THREE.ExtrudeGeometry | null = null;
function notchedGeometry() {
  if (notchedGeo) return notchedGeo;
  const s = new THREE.Shape();
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 0.5) / n) * Math.PI * 2;
    const p = (a: number, r: number) => [Math.cos(a) * r, Math.sin(a) * r] as const;
    const [x0, y0] = p(a0, HEAD_R);
    const [x1, y1] = p(a0 + 0.18, HEAD_R);
    const [x2, y2] = p(a1, HEAD_R * 0.76);
    const [x3, y3] = p(a1 + 0.18, HEAD_R * 0.76);
    if (i === 0) s.moveTo(x0, y0);
    else s.lineTo(x0, y0);
    s.lineTo(x1, y1);
    s.lineTo(x2, y2);
    s.lineTo(x3, y3);
  }
  s.closePath();
  notchedGeo = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 4 });
  return notchedGeo;
}

/** Lot number engraved in the head: dark cut with a bright lower lip, on a transparent background. */
const engravings = new Map<number, THREE.CanvasTexture>();
function engravingTexture(lot: number) {
  let t = engravings.get(lot);
  if (!t) {
    t = makeCanvasTexture(256, 256, (ctx) => {
      ctx.font = `bold 92px ${MONO_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillText(String(lot), 130, 133);
      ctx.fillStyle = "rgba(18,18,18,0.92)";
      ctx.fillText(String(lot), 128, 130);
    });
    engravings.set(lot, t);
  }
  return t;
}

/** Detonator as it stands in its chamber: copper body, steel head (z = 0 at the barrel face). */
function DetonatorMesh({ d, engraved = false }: { d: Detonator; engraved?: boolean }) {
  return (
    <group>
      <mesh position={[0, 0, 0.002]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[HEAD_R * 0.72, HEAD_R * 0.72, 0.008, 20]} />
        <Worn kind="metal" color="#9a6a3e" seed={`det${d.lot}`} metalness={0.85} roughness={0.4} />
      </mesh>
      {d.head === "hex" && (
        <mesh position={[0, 0, 0.0085]} rotation={[Math.PI / 2, Math.PI / 6, 0]}>
          <cylinderGeometry args={[HEAD_R, HEAD_R, 0.006, 6]} />
          <Worn kind="brushed" color="#a7a59d" seed={`head${d.lot}`} />
        </mesh>
      )}
      {d.head === "round" && (
        <mesh position={[0, 0, 0.0085]} rotation={[Math.PI / 2, 0, 0]}>
          <RCyl args={[HEAD_R, HEAD_R, 0.006, 0.0022, 28]} />
          <Worn kind="brushed" color="#a7a59d" seed={`head${d.lot}`} />
        </mesh>
      )}
      {d.head === "notched" && (
        <mesh geometry={notchedGeometry()} position={[0, 0, 0.0055]}>
          <Worn kind="brushed" color="#a7a59d" seed={`head${d.lot}`} />
        </mesh>
      )}
      {engraved ? (
        <mesh position={[0, 0, d.head === "notched" ? 0.0126 : 0.0118]}>
          <planeGeometry args={[HEAD_R * 1.5, HEAD_R * 1.5]} />
          <meshStandardMaterial map={engravingTexture(d.lot)} transparent roughness={0.5} metalness={0.4} />
        </mesh>
      ) : (
        /* Firing pin socket in the middle of the head */
        <mesh position={[0, 0, 0.0117]}>
          <circleGeometry args={[HEAD_R * 0.28, 16]} />
          <meshStandardMaterial color="#1a1a1a" roughness={0.6} />
        </mesh>
      )}
    </group>
  );
}

const Z0 = BARREL_DEPTH;
/** A detonator leaving its chamber: pulled out, then dropped into the tray. */
function Falling({ d, from, slot }: { d: Detonator; from: [number, number]; slot: number }) {
  const g = useRef<THREE.Group>(null);
  const t = useRef(0);
  const rest: [number, number, number] = [CENTER[0] - 0.055 + slot * 0.022, TRAY_Y + 0.004, 0.012];
  useFrame((_, dt) => {
    t.current += frameStep(dt);
    const k = t.current;
    const o = g.current;
    if (!o) return;
    if (k < 0.25) {
      o.position.set(from[0], from[1], Z0 + (k / 0.25) * 0.03);
    } else {
      const f = Math.min(1, (k - 0.25) / 0.45);
      const e = f * f;
      o.position.set(from[0] + (rest[0] - from[0]) * f, from[1] + (rest[1] - from[1]) * e, Z0 + 0.03 + (rest[2] - Z0 - 0.03) * f);
      o.rotation.set(f * (Math.PI / 2), f * 0.8, 0);
    }
  });
  return (
    <group ref={g} position={[from[0], from[1], Z0]}>
      <DetonatorMesh d={d} />
    </group>
  );
}

export function BarrelBombView({ state, onAction, active }: BombViewProps<BarrelState, BarrelAction>) {
  const face = useMemo(faceTexture, []);
  const label = useMemo(() => makeWornStencil("EXTRAIRE", { width: 256, height: 64 }), []);
  const under = state.extracted[state.loupe] ? null : (state.chambers[state.loupe] ?? null);
  const barrel = useRef<THREE.Group>(null);
  const magnified = useRef<THREE.Group>(null);
  const lever = useRef<THREE.Group>(null);
  const leverT = useRef(0);
  // Continuous target angle: each turn adds one step, so the barrel never spins the long way round.
  const angle = useRef(state.loupe * STEP);
  const prevLoupe = useRef(state.loupe);
  if (state.loupe !== prevLoupe.current) {
    const d = (((state.loupe - prevLoupe.current) % CHAMBERS) + CHAMBERS) % CHAMBERS;
    angle.current += (d > CHAMBERS / 2 ? d - CHAMBERS : d) * STEP;
    prevLoupe.current = state.loupe;
  }
  useEffect(() => {
    if (active) playToggle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.loupe]);

  // Order in which detonators left the barrel, to lay them side by side in the tray.
  const order = useRef<number[]>(state.extracted.flatMap((x, i) => (x ? [i] : [])));
  const fresh = useRef(new Set<number>());
  state.extracted.forEach((x, i) => {
    if (x && !order.current.includes(i)) {
      order.current.push(i);
      fresh.current.add(i);
    }
  });

  useLayoutEffect(() => {
    if (barrel.current) barrel.current.rotation.z = angle.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, dt) => {
    const b = barrel.current;
    if (b) b.rotation.z += (angle.current - b.rotation.z) * ease(12, dt);
    // The magnified head only shows once the barrel has settled on its notch.
    if (magnified.current && b) magnified.current.visible = Math.abs(angle.current - b.rotation.z) < 0.03;
    leverT.current = Math.max(0, leverT.current - dt);
    if (lever.current) {
      const target = leverT.current > 0 ? -0.022 : 0.022;
      lever.current.position.y += (target - lever.current.position.y) * ease(16, dt);
    }
  });

  const turnTo = (target: number) => {
    const fwd = (target - state.loupe + CHAMBERS) % CHAMBERS;
    if (fwd === 0) return;
    const dir = fwd <= CHAMBERS / 2 ? 1 : -1;
    const n = dir === 1 ? fwd : CHAMBERS - fwd;
    for (let k = 0; k < n; k++) onAction({ type: "turn", dir });
  };

  return (
    <group>
      {/* Barrel: steel drum on its axle, chambers I..VI */}
      <group position={[CENTER[0], CENTER[1], 0]}>
        <mesh position={[0, 0, 0.002]}>
          <circleGeometry args={[BARREL_R + 0.006, 64]} />
          <meshStandardMaterial color="#121212" roughness={0.8} />
        </mesh>
        <group ref={barrel}>
          <mesh position={[0, 0, BARREL_DEPTH / 2]} rotation={[Math.PI / 2, 0, 0]}>
            <RCyl args={[BARREL_R, BARREL_R, BARREL_DEPTH, 0.003, 72]} />
            <Worn kind="brushed" color="#6a6c6e" seed="barrel" />
          </mesh>
          <mesh position={[0, 0, BARREL_DEPTH + 0.0001]}>
            <circleGeometry args={[BARREL_R - 0.0025, 72]} />
            <meshStandardMaterial map={face} metalness={0.6} roughness={0.45} />
          </mesh>
          {state.chambers.map((d, i) => {
            const a = chamberAngle(i);
            const pos: [number, number, number] = [Math.cos(a) * RING, Math.sin(a) * RING, BARREL_DEPTH];
            return (
              <group key={i} position={pos}>
                {/* Click area over the chamber: brings it under the loupe. */}
                <mesh position={[0, 0, 0.013]} onClick={onPart(active, () => turnTo(i))} {...hoverProps(active)}>
                  <circleGeometry args={[HOLE_R + 0.002, 24]} />
                  <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                </mesh>
                {d && !state.extracted[i] && <DetonatorMesh d={d} />}
              </group>
            );
          })}
          <mesh position={[0, 0, BARREL_DEPTH + 0.003]} rotation={[Math.PI / 2, 0, 0]}>
            <RCyl args={[0.0085, 0.0085, 0.006, 0.0015, 24]} />
            <Worn kind="metal" color="#3e4042" seed="axle" />
          </mesh>
        </group>
      </group>

      {/* Extraction loupe, fixed over the top chamber */}
      <group position={[LOUPE[0], LOUPE[1], BARREL_DEPTH + 0.02]}>
        <mesh rotation={[0, 0, 0]}>
          <torusGeometry args={[0.0215, 0.0026, 12, 48]} />
          <Worn kind="brushed" color="#9b978c" seed="loupe" />
        </mesh>
        {/* What the lens magnifies: the head below, larger, with its engraved lot. Shown once the barrel has settled. */}
        <group ref={magnified} position={[0, 0, -0.0172]} scale={1.3}>
          {under && <DetonatorMesh d={under} engraved />}
        </group>
        {/* Convex glass: bright rim reflections, faint tint */}
        <mesh position={[0, 0, 0.0004]} scale={[1, 1, 0.3]}>
          <sphereGeometry args={[0.0205, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial color="#e8f0f0" transparent opacity={0.16} roughness={0.02} metalness={0} clearcoat={1} clearcoatRoughness={0.02} ior={1.5} specularIntensity={1} />
        </mesh>
      </group>
      {/* Short arm holding the loupe ring, pivoting on a post at the edge of the barrel */}
      <mesh position={[LOUPE[0] + 0.0286, LOUPE[1] + 0.0214, BARREL_DEPTH + 0.02]} rotation={[0, 0, 0.6435]}>
        <boxGeometry args={[0.03, 0.005, 0.003]} />
        <Worn kind="metal" color="#55575a" seed="bracket" />
      </mesh>
      <mesh position={[LOUPE[0] + 0.04, LOUPE[1] + 0.03, (BARREL_DEPTH + 0.02) / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.0028, 0.0034, BARREL_DEPTH + 0.02, 16]} />
        <Worn kind="brushed" color="#7a7c7e" seed="post" />
      </mesh>
      {/* EXTRAIRE: a T-handle pulled down along a vertical slot, sprung back up */}
      <group position={[LEVER_X, 0.02, 0]}>
        <RoundedBox args={[0.034, 0.074, 0.008]} radius={0.002} smoothness={3} position={[0, 0, 0.004]}>
          <Worn kind="metal" color="#2a2c2e" seed="xbase" roughness={0.5} />
        </RoundedBox>
        <mesh position={[0, 0, 0.0081]}>
          <planeGeometry args={[0.007, 0.058]} />
          <meshStandardMaterial color="#060606" roughness={0.9} />
        </mesh>
        <Screw position={[0, 0.033, 0.0082]} size={0.0035} />
        <Screw position={[0, -0.033, 0.0082]} size={0.0035} />
        <group
          ref={lever}
          position={[0, 0.022, 0.008]}
          onClick={onPart(active, () => {
            leverT.current = 0.4;
            playLever();
            onAction({ type: "extract" });
          })}
          {...hoverProps(active)}
        >
          <mesh position={[0, 0, 0.007]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0025, 0.0025, 0.014, 12]} />
            <Worn kind="brushed" color="#c3bfb5" seed="xrod" />
          </mesh>
          <mesh position={[0, 0, 0.016]} rotation={[0, 0, Math.PI / 2]}>
            <RCyl args={[0.0055, 0.006, 0.03, 0.0025, 24]} />
            <Worn kind="brushed" color="#b9b6ae" seed="xknob" metalness={0.9} roughness={0.3} />
          </mesh>
        </group>
        <mesh position={[0, -0.05, 0.001]}>
          <planeGeometry args={[0.05, 0.0125]} />
          <meshStandardMaterial map={label} transparent roughness={0.85} />
        </mesh>
      </group>

      {/* Turning buttons, either side of the barrel bottom. The handler sits on the whole group so the
          engraved arrow on top does not swallow the click. */}
      {([-1, 1] as const).map((dir) => (
        <group
          key={dir}
          position={[CENTER[0] + dir * (BARREL_R - 0.012), CENTER[1] - BARREL_R - 0.01, 0]}
          onClick={onPart(active, () => onAction({ type: "turn", dir: dir === 1 ? -1 : 1 }))}
          {...hoverProps(active)}
        >
          <mesh position={[0, 0, 0.0012]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.016, 0.016, 0.0024, 32]} />
            <Worn kind="metal" color="#55575a" seed={`turncol${dir}`} />
          </mesh>
          <mesh position={[0, 0, 0.006]} rotation={[Math.PI / 2, 0, 0]}>
            <RCyl args={[0.0128, 0.0134, 0.01, 0.0025, 32]} />
            <Worn kind="plastic" color="#1d1e1f" seed={`turn${dir}`} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.0112]}>
            <planeGeometry args={[0.02, 0.02]} />
            <meshStandardMaterial map={arrowTexture(dir)} transparent roughness={0.6} />
          </mesh>
        </group>
      ))}

      {/* Tray for extracted detonators */}
      <group position={[CENTER[0], TRAY_Y, 0]}>
        <mesh position={[0, -0.006, 0.012]}>
          <boxGeometry args={[0.16, 0.003, 0.024]} />
          <Worn kind="metal" color="#3b3d3f" seed="tray" />
        </mesh>
        <mesh position={[0, -0.003, 0.0235]}>
          <boxGeometry args={[0.16, 0.008, 0.002]} />
          <Worn kind="metal" color="#3b3d3f" seed="traylip" />
        </mesh>
      </group>
      {order.current.map((i, slot) => {
        const d = state.chambers[i];
        if (!d) return null;
        // Position of the chamber when it was extracted: always under the loupe.
        return fresh.current.has(i) ? (
          <Falling key={i} d={d} from={[LOUPE[0], LOUPE[1]]} slot={slot} />
        ) : (
          <group key={i} position={[CENTER[0] - 0.055 + slot * 0.022, TRAY_Y + 0.004, 0.012]} rotation={[Math.PI / 2, 0.8, 0]}>
            <DetonatorMesh d={d} />
          </group>
        );
      })}
    </group>
  );
}

const arrows = new Map<number, THREE.CanvasTexture>();
function arrowTexture(dir: -1 | 1) {
  let t = arrows.get(dir);
  if (!t) {
    t = makeCanvasTexture(64, 64, (ctx) => {
      ctx.fillStyle = "#e6e1d2";
      ctx.font = `bold 50px ${MONO_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(dir === 1 ? "↻" : "↺", 32, 34);
    });
    arrows.set(dir, t);
  }
  return t;
}
