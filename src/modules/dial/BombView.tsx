import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rng } from "../../core/rng";
import { fitText, makeCanvasTexture, MONO_FONT } from "../../three/textures";
import { RCyl, Worn } from "../../three/wear";
import { hoverProps, onPart, type BombViewProps } from "../view";
import type { DialAction, DialState } from "./logic";

const DIAL_R = 0.085;
const DIAL_CENTER: [number, number] = [-0.03, -0.025];
const HOLE_RING = 0.7; // × radius
const HOLE_R = 0.14; // × radius
/** Hole k (digit 1..9 then 0) sits at -30° + 30°·k (counter-clockwise from 3 o'clock). */
const holeAngleDeg = (k: number) => -30 + 30 * k;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

/**
 * Enamelled number plate under the finger wheel: digits show through the holes, 4 mm below the wheel.
 * Shadows are baked where the wheel overhangs so the holes read as wells, not as stickers.
 */
function plateTexture() {
  return makeCanvasTexture(512, 512, (ctx) => {
    const c = 256;
    const R = 256;
    ctx.fillStyle = "#e6dcc0";
    ctx.fillRect(0, 0, 512, 512);
    const rng = new Rng("dial-plate");
    // Aged enamel: yellowed patches and fine crazing.
    for (let i = 0; i < 40; i++) {
      const x = rng.next() * 512;
      const y = rng.next() * 512;
      const r = 10 + rng.next() * 50;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(170,140,80,${0.05 + rng.next() * 0.08})`);
      g.addColorStop(1, "rgba(170,140,80,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.strokeStyle = "rgba(90,70,40,0.18)";
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 60; i++) {
      let x = rng.next() * 512;
      let y = rng.next() * 512;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 4; j++) {
        x += (rng.next() - 0.5) * 30;
        y += (rng.next() - 0.5) * 30;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    DIGITS.forEach((digit, k) => {
      const a = (-holeAngleDeg(k) * Math.PI) / 180; // canvas y points down
      const x = c + Math.cos(a) * R * HOLE_RING;
      const y = c + Math.sin(a) * R * HOLE_RING;
      // Printed digit, slightly soft (letterpress on enamel).
      ctx.fillStyle = "#151310";
      ctx.font = `bold 50px ${MONO_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 1.5;
      ctx.fillText(String(digit), x, y + 3);
      ctx.shadowBlur = 0;
      // Contact shadow inside the well: darker under the top-right wall (the lamp comes from the top right).
      const hr = R * HOLE_R;
      const g = ctx.createRadialGradient(x - hr * 0.25, y + hr * 0.25, hr * 0.45, x, y, hr * 1.05);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.75, "rgba(0,0,0,0.22)");
      g.addColorStop(1, "rgba(0,0,0,0.6)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, hr * 1.1, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}

/** Finger wheel: a real plate with ten drilled holes and rounded edges. */
function wheelGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, DIAL_R * 0.97, 0, Math.PI * 2, false);
  DIGITS.forEach((_, k) => {
    const a = (holeAngleDeg(k) * Math.PI) / 180;
    const hole = new THREE.Path();
    hole.absarc(Math.cos(a) * DIAL_R * HOLE_RING, Math.sin(a) * DIAL_R * HOLE_RING, DIAL_R * HOLE_R, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  });
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.0024,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0008,
    bevelSegments: 4,
    curveSegments: 40,
  });
}

function cardTexture() {
  return makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#ece4cc";
    ctx.fillRect(0, 0, 256, 256);
    const rng = new Rng("dial-card");
    for (let i = 0; i < 1500; i++) {
      ctx.fillStyle = `rgba(120,100,60,${rng.next() * 0.12})`;
      ctx.fillRect(rng.next() * 256, rng.next() * 256, 1, 1);
    }
    ctx.fillStyle = "#2a2722";
    ctx.font = `bold 30px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CENTRAL", 128, 108);
    ctx.fillText("SECTION D", 128, 146);
  });
}

function labelTexture(text: string) {
  return makeCanvasTexture(512, 96, (ctx) => {
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = "#f2f2f2";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, text, 470, 64, MONO_FONT);
    ctx.fillText(text, 256, 52);
  });
}

function engravedTexture(text: string) {
  return makeCanvasTexture(256, 64, (ctx) => {
    ctx.fillStyle = "#6d6a60";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#1a1a1a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, text, 230, 36, MONO_FONT);
    ctx.fillText(text, 128, 34);
  });
}

export function DialBombView({ state, onAction, active }: BombViewProps<DialState, DialAction>) {
  const plate = useMemo(plateTexture, []);
  const card = useMemo(cardTexture, []);
  const wheelGeo = useMemo(wheelGeometry, []);
  const dialRef = useRef<THREE.Group>(null);
  const label = useMemo(() => labelTexture(`${state.codeName} ${state.callDigit}`), [state.codeName, state.callDigit]);
  const offHookTex = useMemo(() => engravedTexture("▲ DÉCROCHÉ"), []);
  const wheelRef = useRef<THREE.Group>(null);
  const handsetRef = useRef<THREE.Group>(null);
  /** Animation: target angle (rad, clockwise) then return. */
  const anim = useRef<{ target: number; phase: "out" | "back" | "idle"; angle: number }>({ target: 0, phase: "idle", angle: 0 });

  useFrame((_, dt) => {
    const a = anim.current;
    if (a.phase === "out") {
      a.angle = Math.min(a.target, a.angle + dt * 9);
      if (a.angle >= a.target) a.phase = "back";
    } else if (a.phase === "back") {
      a.angle = Math.max(0, a.angle - dt * 4.5); // the spring returns slower
      if (a.angle <= 0) a.phase = "idle";
    }
    if (wheelRef.current) wheelRef.current.rotation.z = -a.angle;
    const h = handsetRef.current;
    if (h) {
      const lift = state.offHook ? 1 : 0;
      h.position.z += (0.018 + lift * 0.05 - h.position.z) * Math.min(1, dt * 12);
      h.rotation.y += (lift * 0.5 - h.rotation.y) * Math.min(1, dt * 12);
    }
  });

  const onWheel = onPart(active, (e) => {
    if (anim.current.phase !== "idle" || !dialRef.current) return;
    // Hit point in the (fixed) dial frame, in radii: the wheel is at rest when idle.
    const local = dialRef.current.worldToLocal(e.point.clone());
    const x = local.x / DIAL_R;
    const y = local.y / DIAL_R;
    const r = Math.hypot(x, y);
    if (Math.abs(r - HOLE_RING) > HOLE_R * 1.3) return;
    const ang = (Math.atan2(y, x) * 180) / Math.PI;
    const k = DIGITS.findIndex((_, i) => {
      const d = Math.abs(((ang - holeAngleDeg(i) + 540) % 360) - 180);
      return d < 13;
    });
    if (k < 0) return;
    anim.current = { target: ((k + 1) * 30 * Math.PI) / 180, phase: "out", angle: 0 };
    onAction({ type: "dial", digit: DIGITS[k] as number });
  });

  return (
    <group>
      {/* Dymo label */}
      <mesh position={[-0.03, 0.105, 0.002]}>
        <planeGeometry args={[0.15, 0.028]} />
        <meshStandardMaterial map={label} roughness={0.4} />
      </mesh>

      {/* Rotary dial */}
      <group position={[DIAL_CENTER[0], DIAL_CENTER[1], 0]}>
        <mesh position={[0, 0, 0.004]} rotation={[Math.PI / 2, 0, 0]}>
          <RCyl args={[DIAL_R * 1.05, DIAL_R * 1.07, 0.008, 0.0025, 64]} />
          <Worn kind="plastic" color="#d9d3bf" seed="bezel" />
        </mesh>
        <group ref={dialRef} onClick={onWheel} {...hoverProps(active)}>
          {/* Number plate, seen through the holes */}
          <mesh position={[0, 0, 0.0082]}>
            <circleGeometry args={[DIAL_R, 64]} />
            <meshStandardMaterial map={plate} roughness={0.45} />
          </mesh>
          <group ref={wheelRef} position={[0, 0, 0.0096]}>
            <mesh geometry={wheelGeo}>
              <Worn kind="plastic" color="#141414" seed="wheel" roughness={0.28} repeat={[10, 10]} />
            </mesh>
          </group>
          {/* Fixed centre card under a chrome ring */}
          <mesh position={[0, 0, 0.0134]}>
            <circleGeometry args={[DIAL_R * 0.34, 48]} />
            <meshStandardMaterial map={card} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0, 0.0134]}>
            <torusGeometry args={[DIAL_R * 0.35, 0.0016, 10, 64]} />
            <Worn kind="brushed" color="#cfcbc2" seed="cardring" />
          </mesh>
        </group>
        {/* Finger stop at -60° */}
        <mesh
          position={[Math.cos((-60 * Math.PI) / 180) * DIAL_R * 0.98, Math.sin((-60 * Math.PI) / 180) * DIAL_R * 0.98, 0.0155]}
          rotation={[0, 0, (-60 * Math.PI) / 180]}
        >
          <boxGeometry args={[0.022, 0.005, 0.008]} />
          <Worn kind="brushed" color="#c9c9c9" seed="stop" />
        </mesh>
      </group>

      {/* Cradle + handset */}
      <group position={[0.1, -0.01, 0]}>
        {[-1, 1].map((k) => (
          <mesh key={k} position={[0, k * 0.07, 0.012]}>
            <boxGeometry args={[0.03, 0.012, 0.024]} />
            <Worn kind="plastic" color="#1a1a1a" seed={`cradle${k}`} roughness={0.4} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0.0015]}>
          <planeGeometry args={[0.045, 0.012]} />
          <meshStandardMaterial map={offHookTex} />
        </mesh>
        <group ref={handsetRef} position={[0, 0, 0.018]} onClick={onPart(active, () => onAction({ type: "hook" }))} {...hoverProps(active)}>
          <mesh>
            <capsuleGeometry args={[0.009, 0.13, 8, 24]} />
            <Worn kind="plastic" color="#161616" seed="handset" roughness={0.32} repeat={[1, 3]} />
          </mesh>
          {[-1, 1].map((k) => (
            <mesh key={k} position={[0, k * 0.07, 0.004]} rotation={[Math.PI / 2, 0, 0]}>
              <RCyl args={[0.018, 0.015, 0.022, 0.005, 32]} />
              <Worn kind="plastic" color="#161616" seed={`cup${k}`} roughness={0.32} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}
