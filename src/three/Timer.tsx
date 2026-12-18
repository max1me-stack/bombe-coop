import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Rng } from "../core/rng";
import { erode, makeCanvasTexture, MONO_FONT, STENCIL_FONT } from "./textures";
import { RCyl, Worn } from "./wear";
import { roundedRect } from "./Drums";

/**
 * Countdown in glass display tubes behind a smoked window, strike lamps under it.
 * Lamps show ✕ when lit and a hollow ○ when not: the state never depends on colour alone.
 */

/** Housing around the tube window: w, h are the window opening; t is the width of the frame around it. */
const HOUSING = { w: 0.216, h: 0.102, t: 0.013, d: 0.03, y: 0.03 };
const LAMP_Y = -0.082;

/**
 * Lit counter face: orange digits on a dark glass panel, with the unlit "88:88" segments faintly visible
 * behind them, as on a real illuminated timer readout.
 */
function drawReadout(ctx: CanvasRenderingContext2D, time: string) {
  const w = 512;
  const h = 224;
  ctx.fillStyle = "#0b0908";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold 170px ${MONO_FONT}`;
  ctx.fillStyle = "rgba(255,140,40,0.07)";
  ctx.fillText("88:88", w / 2, h / 2 + 8);
  ctx.shadowColor = "rgba(255,110,20,0.95)";
  ctx.shadowBlur = 26;
  ctx.fillStyle = "#ff9a33";
  ctx.fillText(time, w / 2, h / 2 + 8);
  ctx.shadowBlur = 6;
  ctx.fillStyle = "#ffd29a";
  ctx.fillText(time, w / 2, h / 2 + 8);
  ctx.shadowBlur = 0;
  // Fine horizontal scan of the diffuser.
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
}

/** Stamped aluminium tag, riveted. */
/**
 * Stamped brass-grey nameplate: letters struck into the metal (bump), a pressed rim round the edge,
 * two domed rivets through the plate itself.
 */
function Tag({ text, position, size }: { text: string; position: [number, number, number]; size: [number, number] }) {
  const maps = useMemo(() => {
    const W = 512;
    const H = Math.round((W * size[1]) / size[0]);
    const rim = Math.round(H * 0.12);
    const textSize = H * 0.5;
    const draw = (height: boolean) =>
      makeCanvasTexture(W, H, (ctx) => {
        const rng = new Rng(`tag:${text}`);
        ctx.fillStyle = height ? "#808080" : "#9d998b";
        ctx.fillRect(0, 0, W, H);
        if (!height) {
          for (let i = 0; i < 500; i++) {
            ctx.fillStyle = `rgba(${rng.next() > 0.5 ? "255,255,255" : "0,0,0"},${rng.next() * 0.07})`;
            ctx.fillRect(rng.next() * W - 40, rng.next() * H, 40 + rng.next() * 120, 1);
          }
        }
        // Pressed rim
        ctx.strokeStyle = height ? "#b0b0b0" : "rgba(255,250,235,0.18)";
        ctx.lineWidth = rim * 0.5;
        ctx.strokeRect(rim, rim, W - rim * 2, H - rim * 2);
        // Struck letters: recessed, with dirt in the bottom of the strokes
        ctx.font = `bold ${textSize}px ${MONO_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        const m = ctx.measureText(text);
        const y = H / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
        ctx.fillStyle = height ? "#3a3a3a" : "rgba(28,25,19,0.92)";
        ctx.fillText(text, W / 2, y);
        if (!height) {
          const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.55);
          g.addColorStop(0, "rgba(40,35,25,0)");
          g.addColorStop(1, "rgba(40,35,25,0.35)");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        }
      });
    const map = draw(false);
    const bump = draw(true);
    bump.colorSpace = THREE.NoColorSpace;
    return { map, bump };
  }, [text, size]);
  const depth = 0.0022;
  return (
    <group position={position}>
      <RoundedBox args={[size[0], size[1], depth]} radius={0.0008} smoothness={3} position={[0, 0, depth / 2]}>
        <meshStandardMaterial color="#8f8b7e" metalness={0.7} roughness={0.45} />
      </RoundedBox>
      <mesh position={[0, 0, depth + 0.00005]}>
        <planeGeometry args={[size[0] - 0.0016, size[1] - 0.0016]} />
        <meshStandardMaterial map={maps.map} bumpMap={maps.bump} bumpScale={2} metalness={0.65} roughness={0.42} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (size[0] / 2 - 0.0032), 0, depth]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.55, 1]}>
          <sphereGeometry args={[0.0014, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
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
  const tex = useMemo(() => lampSymbol(true), []);
  return (
    <group position={[x, LAMP_Y, 0.0105]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.003]}>
        <RCyl args={[0.0115, 0.0125, 0.006, 0.0015, 40]} />
        <Worn kind="brushed" color="#c9c6be" seed={`lampbezel${x}`} />
      </mesh>
      {lit ? (
        <>
          <mesh position={[0, 0, 0.0062]}>
            <circleGeometry args={[0.0088, 32]} />
            <meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={1.2} roughness={0.35} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 0.0062]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.55, 1]}>
            <sphereGeometry args={[0.009, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshPhysicalMaterial color="#ff8070" transparent opacity={0.25} roughness={0.08} clearcoat={1} depthWrite={false} />
          </mesh>
        </>
      ) : (
        // Off: just a dark, glossy glass dome.
        <mesh position={[0, 0, 0.0062]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.55, 1]}>
          <sphereGeometry args={[0.009, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial color="#1a0907" roughness={0.12} clearcoat={1} clearcoatRoughness={0.05} />
        </mesh>
      )}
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
    ctx.font = `bold 54px ${STENCIL_FONT}`;
    ctx.textAlign = "center";
    // Centre on the letters' real ink box, not on the font's em box (stencil caps sit high in it).
    ctx.textBaseline = "alphabetic";
    const m = ctx.measureText("MINUTERIE  MOD. 7-D");
    ctx.fillText("MINUTERIE  MOD. 7-D", 256, 32 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, 460);
    erode(ctx, 512, 64, new Rng("timer-legend"), 1.1);
  });
}

export function Timer({ timeText, strikes, maxStrikes }: { timeText: string; strikes: number; maxStrikes: number }) {
  const glass = useMemo(windowTexture, []);
  const legend = useMemo(legendTexture, []);
  const readout = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 224;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { ctx: c.getContext("2d"), tex };
  }, []);
  useEffect(() => {
    if (!readout.ctx) return;
    drawReadout(readout.ctx, timeText);
    readout.tex.needsUpdate = true;
  }, [readout, timeText]);
  const lampGap = 0.034;
  const lampStart = -((maxStrikes - 1) * lampGap) / 2 + 0.03;
  const { w: iw, h: ih, t, d, y } = HOUSING;
  const w = iw + t * 2;
  const h = ih + t * 2;
  // The frame is one piece: a rounded plate with the window cut out, bevelled all round.
  const frameGeometry = useMemo(() => {
    const bevel = 0.0015;
    const shape = roundedRect(-w / 2 + bevel, -h / 2 + bevel, w - bevel * 2, h - bevel * 2, 0.004);
    shape.holes.push(roundedRect(-iw / 2 - bevel, -ih / 2 - bevel, iw + bevel * 2, ih + bevel * 2, 0.002));
    const g = new THREE.ExtrudeGeometry(shape, { depth: d - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, bevel);
    return g;
  }, [w, h, iw, ih, d]);
  return (
    <group>
      {/* Housing frame around the tube window */}
      <mesh geometry={frameGeometry} position={[0, y, 0.01]}>
        <Worn kind="metal" color="#26282a" seed="timerframe" roughness={0.55} />
      </mesh>
      {/* Inside of the box: matt black, faint glow of the tubes (no light: it would leak onto the panel outside) */}
      <mesh position={[0, y, 0.0106]}>
        {/* As large as the whole housing, so no panel texture shows round the window's bevel */}
        <planeGeometry args={[w - 0.002, h - 0.002]} />
        <meshBasicMaterial color="#0b0908" />
      </mesh>
      {/* Readout set 1 cm back inside the box */}
      <mesh position={[0, y, 0.02]}>
        <planeGeometry args={[iw + 0.003, ih + 0.003]} />
        <meshBasicMaterial map={readout.tex} toneMapped={false} />
      </mesh>
      {/* Smoked glass window */}
      <mesh position={[0, y, 0.01 + d - 0.001]}>
        <planeGeometry args={[w - t * 2, h - t * 2]} />
        <meshPhysicalMaterial color="#2a2018" transparent opacity={0.22} roughness={0.06} clearcoat={1} map={glass} depthWrite={false} />
      </mesh>
      {/* Painted legend on the frame */}
      <mesh position={[0, y + h / 2 - t / 2, 0.01 + d + 0.0002]}>
        <planeGeometry args={[w * 0.62, t * 0.8]} />
        <meshStandardMaterial map={legend} transparent roughness={0.85} />
      </mesh>
      {/* Strike row */}
      <Tag text="ERREURS" position={[-0.075, LAMP_Y, 0.0101]} size={[0.056, 0.018]} />
      {Array.from({ length: maxStrikes }, (_, i) => (
        <StrikeLamp key={i} x={lampStart + i * lampGap} lit={i < strikes} />
      ))}
    </group>
  );
}
