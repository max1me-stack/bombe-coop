import { RoundedBox } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { Rng } from "../core/rng";
import { erode, makeCanvasTexture, MONO_FONT, stampText, STENCIL_FONT } from "./textures";
import { RCyl, Worn } from "./wear";

/**
 * Countdown in glass display tubes behind a smoked window, strike lamps under it.
 * Lamps show ✕ when lit and a hollow ○ when not: the state never depends on colour alone.
 */

const TUBE_R = 0.0165;
const TUBE_H = 0.056;
const TUBE_PITCH = 0.044;
const HOUSING = { w: 0.232, h: 0.118, d: 0.03, y: 0.03 };
const LAMP_Y = -0.082;

/** Glowing digit with the faint unlit cathodes stacked behind it, as in a real tube. */
const digitCache = new Map<string, THREE.CanvasTexture>();
function digitTexture(d: string): THREE.CanvasTexture {
  let t = digitCache.get(d);
  if (t) return t;
  t = makeCanvasTexture(128, 200, (ctx) => {
    ctx.clearRect(0, 0, 128, 200);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `150px ${MONO_FONT}`;
    // Unlit cathodes: thin dark-copper wire shapes.
    ctx.strokeStyle = "rgba(120,80,50,0.35)";
    ctx.lineWidth = 2;
    for (const ghost of ["8", "0", "3"]) ctx.strokeText(ghost, 64, 104);
    // Lit cathode: a hot core and an orange glow around it.
    ctx.lineWidth = 7;
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(255,110,20,1)";
    ctx.shadowBlur = 22;
    ctx.strokeStyle = "rgba(255,140,40,0.95)";
    ctx.strokeText(d, 64, 104);
    ctx.shadowBlur = 8;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255,225,170,1)";
    ctx.strokeText(d, 64, 104);
    // Hexagonal anode mesh in front.
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(40,30,25,0.45)";
    ctx.lineWidth = 1;
    const s = 9;
    for (let y = 0; y < 200; y += s * 0.87) {
      for (let x = (Math.round(y / (s * 0.87)) % 2) * (s / 2); x < 128; x += s) {
        ctx.beginPath();
        ctx.arc(x, y, s / 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
  digitCache.set(d, t);
  return t;
}

function Tube({ x, digit }: { x: number; digit: string }) {
  const tex = digitTexture(digit);
  return (
    <group position={[x, HOUSING.y - 0.004, 0.026]}>
      {/* Glass envelope with a domed top and the sealed exhaust tip */}
      <mesh>
        <cylinderGeometry args={[TUBE_R, TUBE_R, TUBE_H, 32, 1, true]} />
        <meshPhysicalMaterial color="#e8eef0" transparent opacity={0.16} roughness={0.05} clearcoat={1} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh position={[0, TUBE_H / 2, 0]}>
        <sphereGeometry args={[TUBE_R, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color="#e8eef0" transparent opacity={0.18} roughness={0.05} clearcoat={1} depthWrite={false} />
      </mesh>
      <mesh position={[0, TUBE_H / 2 + TUBE_R + 0.002, 0]}>
        <coneGeometry args={[0.0025, 0.006, 12]} />
        <meshPhysicalMaterial color="#d9e2e4" transparent opacity={0.35} roughness={0.1} depthWrite={false} />
      </mesh>
      {/* Digit, facing out */}
      <mesh position={[0, 0.003, 0.002]}>
        <planeGeometry args={[0.026, 0.042]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      {/* Black bakelite socket */}
      <mesh position={[0, -TUBE_H / 2 - 0.002, 0]}>
        <RCyl args={[TUBE_R + 0.0015, TUBE_R + 0.002, 0.008, 0.0015, 32]} />
        <Worn kind="plastic" color="#141414" seed={`socket${x}`} roughness={0.4} />
      </mesh>
    </group>
  );
}

/** Two neon dots for the colon. */
function Colon({ x }: { x: number }) {
  return (
    <group position={[x, HOUSING.y + 0.004, 0.022]}>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[0, k * 0.012, 0]}>
          <sphereGeometry args={[0.0028, 16, 12]} />
          <meshBasicMaterial color="#ffae4a" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Stamped aluminium tag, riveted. */
function Tag({ text, position, size }: { text: string; position: [number, number, number]; size: [number, number] }) {
  const tex = useMemo(
    () =>
      makeCanvasTexture(256, Math.round((256 * size[1]) / size[0]), (ctx) => {
        const h = ctx.canvas.height;
        ctx.fillStyle = "#a7a396";
        ctx.fillRect(0, 0, 256, h);
        const rng = new Rng(`tag:${text}`);
        for (let i = 0; i < 400; i++) {
          ctx.fillStyle = `rgba(${rng.next() > 0.5 ? "255,255,255" : "0,0,0"},${rng.next() * 0.08})`;
          ctx.fillRect(0, rng.next() * h, 256, 1);
        }
        stampText(ctx, text, 128, h / 2 + 2, h * 0.6);
        // Grime in the corners and around the rivets.
        const g = ctx.createRadialGradient(128, h / 2, h * 0.4, 128, h / 2, 140);
        g.addColorStop(0, "rgba(40,35,25,0)");
        g.addColorStop(1, "rgba(40,35,25,0.4)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, h);
      }),
    [text, size],
  );
  return (
    <group position={position}>
      <RoundedBox args={[size[0], size[1], 0.0012]} radius={0.0005} smoothness={2} position={[0, 0, 0.0006]}>
        <Worn kind="brushed" color="#a7a396" seed={`tag${text}`} />
      </RoundedBox>
      <mesh position={[0, 0, 0.00125]}>
        <planeGeometry args={[size[0] * 0.82, size[1] * 0.92]} />
        <meshStandardMaterial map={tex} metalness={0.6} roughness={0.45} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (size[0] / 2 - 0.0025), 0, 0.0012]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.5, 1]}>
          <sphereGeometry args={[0.0012, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <Worn kind="metal" color="#8d887c" seed={`rivet${text}${s}`} />
        </mesh>
      ))}
    </group>
  );
}

function lampSymbol(lit: boolean) {
  return makeCanvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = lit ? "#c8301c" : "#240a07";
    ctx.fillRect(0, 0, 128, 128);
    // Faceted lens pattern.
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.lineWidth = 2;
    for (let r = 14; r < 64; r += 12) {
      ctx.beginPath();
      ctx.arc(64, 64, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = lit ? "#fff3e6" : "rgba(170,140,130,0.5)";
    ctx.lineCap = "round";
    ctx.lineWidth = 12;
    ctx.beginPath();
    if (lit) {
      ctx.moveTo(38, 38);
      ctx.lineTo(90, 90);
      ctx.moveTo(90, 38);
      ctx.lineTo(38, 90);
    } else {
      ctx.lineWidth = 8;
      ctx.arc(64, 64, 26, 0, Math.PI * 2);
    }
    ctx.stroke();
  });
}

/** Pilot lamp: knurled chrome bezel, faceted red lens; lit = ✕ and glowing. */
function StrikeLamp({ x, lit }: { x: number; lit: boolean }) {
  const tex = useMemo(() => lampSymbol(lit), [lit]);
  return (
    <group position={[x, LAMP_Y, 0.0105]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.003]}>
        <RCyl args={[0.0115, 0.0125, 0.006, 0.0015, 40]} />
        <Worn kind="brushed" color="#c9c6be" seed={`lampbezel${x}`} />
      </mesh>
      <mesh position={[0, 0, 0.0062]}>
        <circleGeometry args={[0.0088, 32]} />
        <meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={lit ? 1.2 : 0} roughness={0.35} toneMapped={!lit} />
      </mesh>
      <mesh position={[0, 0, 0.0062]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.55, 1]}>
        <sphereGeometry args={[0.009, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color={lit ? "#ff8070" : "#3a0c08"} transparent opacity={lit ? 0.25 : 0.4} roughness={0.08} clearcoat={1} depthWrite={false} />
      </mesh>
      {lit && <pointLight color="#ff3a20" intensity={0.03} distance={0.06} position={[0, 0, 0.012]} />}
    </group>
  );
}

function windowTexture() {
  // Smoked glass: faint smears and dust that catch the light.
  return makeCanvasTexture(256, 128, (ctx) => {
    ctx.fillStyle = "rgba(255,255,255,0)";
    ctx.clearRect(0, 0, 256, 128);
    const rng = new Rng("timer-glass");
    for (let i = 0; i < 25; i++) {
      const x = rng.next() * 256;
      const y = rng.next() * 128;
      const r = 8 + rng.next() * 30;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${0.04 + rng.next() * 0.06})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rng.next() * 0.25})`;
      ctx.fillRect(rng.next() * 256, rng.next() * 128, 1, 1);
    }
  });
}

function legendTexture() {
  return makeCanvasTexture(512, 64, (ctx) => {
    ctx.clearRect(0, 0, 512, 64);
    ctx.fillStyle = "rgba(222,216,196,0.85)";
    ctx.font = `40px ${STENCIL_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("MINUTERIE  MOD. 7-D", 256, 34);
    erode(ctx, 512, 64, new Rng("timer-legend"), 1.1);
  });
}

export function Timer({ timeText, strikes, maxStrikes }: { timeText: string; strikes: number; maxStrikes: number }) {
  const glass = useMemo(windowTexture, []);
  const legend = useMemo(legendTexture, []);
  const chars = [...timeText];
  const xs: number[] = [];
  {
    // 4 tubes + a narrow colon gap.
    const widths = chars.map((ch) => (ch === ":" ? TUBE_PITCH * 0.45 : TUBE_PITCH));
    const total = widths.reduce((a, b) => a + b, 0);
    let x = -total / 2;
    for (const w of widths) {
      xs.push(x + w / 2);
      x += w;
    }
  }
  const lampGap = 0.034;
  const lampStart = -((maxStrikes - 1) * lampGap) / 2 + 0.03;
  const { w, h, d, y } = HOUSING;
  const t = 0.008; // frame thickness
  return (
    <group>
      {/* Housing frame around the tube window */}
      {[
        [0, y + h / 2 - t / 2, w, t],
        [0, y - h / 2 + t / 2, w, t],
        [-w / 2 + t / 2, y, t, h],
        [w / 2 - t / 2, y, t, h],
      ].map(([fx, fy, fw, fh], i) => (
        <RoundedBox key={i} args={[fw as number, fh as number, d]} radius={0.002} smoothness={3} position={[fx as number, fy as number, 0.01 + d / 2]}>
          <Worn kind="metal" color="#26282a" seed={`timerframe${i}`} roughness={0.55} />
        </RoundedBox>
      ))}
      {/* Inside of the box: matt black, lit by the tubes */}
      <mesh position={[0, y, 0.0106]}>
        <planeGeometry args={[w - t * 2, h - t * 2]} />
        <meshStandardMaterial color="#0d0c0b" roughness={0.95} />
      </mesh>
      <pointLight color="#ff8a2a" intensity={0.12} distance={0.16} decay={2} position={[0, y, 0.03]} />
      {chars.map((ch, i) => (ch === ":" ? <Colon key={i} x={xs[i] ?? 0} /> : <Tube key={i} x={xs[i] ?? 0} digit={ch} />))}
      {/* Smoked glass window */}
      <mesh position={[0, y, 0.01 + d - 0.001]}>
        <planeGeometry args={[w - t * 2, h - t * 2]} />
        <meshPhysicalMaterial color="#2a2018" transparent opacity={0.22} roughness={0.06} clearcoat={1} map={glass} depthWrite={false} />
      </mesh>
      {/* Painted legend on the frame */}
      <mesh position={[0, y + h / 2 - t / 2, 0.01 + d + 0.0002]}>
        <planeGeometry args={[w * 0.6, t * 0.75]} />
        <meshStandardMaterial map={legend} transparent roughness={0.85} />
      </mesh>
      {/* Strike row */}
      <Tag text="ERREURS" position={[-0.075, LAMP_Y, 0.0101]} size={[0.05, 0.016]} />
      {Array.from({ length: maxStrikes }, (_, i) => (
        <StrikeLamp key={i} x={lampStart + i * lampGap} lit={i < strikes} />
      ))}
    </group>
  );
}
