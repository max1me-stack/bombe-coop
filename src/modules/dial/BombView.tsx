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

function wheelTexture() {
  return makeCanvasTexture(512, 512, (ctx) => {
    const c = 256;
    const g = ctx.createRadialGradient(c - 60, c - 60, 20, c, c, 256);
    g.addColorStop(0, "#2b2b2b");
    g.addColorStop(1, "#0b0b0b");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c, c, 254, 0, Math.PI * 2);
    ctx.fill();
    DIGITS.forEach((digit, k) => {
      const a = (-holeAngleDeg(k) * Math.PI) / 180; // canvas y points down
      const x = c + Math.cos(a) * 256 * HOLE_RING;
      const y = c + Math.sin(a) * 256 * HOLE_RING;
      ctx.fillStyle = "#e8e0c8";
      ctx.beginPath();
      ctx.arc(x, y, 256 * HOLE_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = "#111";
      ctx.font = `bold 46px ${MONO_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(digit), x, y + 2);
    });
    // Wear: fingers drag clockwise from each hole towards the stop and polish the black paint.
    const rng = new Rng("dial-wear");
    ctx.lineCap = "round";
    for (let k = 0; k < 10; k++) {
      const a0 = (-holeAngleDeg(k) * Math.PI) / 180;
      for (let s = 0; s < 3; s++) {
        ctx.strokeStyle = `rgba(150,150,150,${0.05 + rng.next() * 0.06})`;
        ctx.lineWidth = 10 + rng.next() * 18;
        ctx.beginPath();
        ctx.arc(c, c, 256 * HOLE_RING + (rng.next() - 0.5) * 30, a0 + 0.15, a0 + 0.5 + rng.next() * 0.6);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 90; i++) {
      const x = rng.next() * 512;
      const y = rng.next() * 512;
      const ang = rng.next() * Math.PI * 2;
      const len = 6 + rng.next() * 40;
      ctx.strokeStyle = `rgba(200,200,200,${0.06 + rng.next() * 0.12})`;
      ctx.lineWidth = 0.6 + rng.next();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    // Centre card
    ctx.fillStyle = "#e8e0c8";
    ctx.beginPath();
    ctx.arc(c, c, 256 * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#333";
    ctx.font = `bold 30px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("CENTRAL", c, c - 14);
    ctx.fillText("SECTION D", c, c + 22);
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
  const wheel = useMemo(wheelTexture, []);
  const label = useMemo(() => labelTexture(`${state.codeName} ${state.callDigit}`), [state.codeName, state.callDigit]);
  const offHookTex = useMemo(() => engravedTexture("▲ DÉCROCHÉ"), []);
  const wheelRef = useRef<THREE.Mesh>(null);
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
    if (anim.current.phase !== "idle" || !e.uv) return;
    // uv → disc coordinates, undo the current rotation (idle = 0).
    const x = (e.uv.x - 0.5) * 2;
    const y = (e.uv.y - 0.5) * 2;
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
        <mesh ref={wheelRef} position={[0, 0, 0.0085]} onClick={onWheel} {...hoverProps(active)}>
          <circleGeometry args={[DIAL_R, 64]} />
          <meshStandardMaterial map={wheel} roughness={0.25} metalness={0.1} />
        </mesh>
        {/* Finger stop at -60° */}
        <mesh
          position={[Math.cos((-60 * Math.PI) / 180) * DIAL_R * 0.98, Math.sin((-60 * Math.PI) / 180) * DIAL_R * 0.98, 0.014]}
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
