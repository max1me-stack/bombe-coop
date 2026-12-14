import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { fitText, makeCanvasTexture, MONO_FONT } from "../../three/textures";
import { RCyl, Screw, slotFaceTexture, Worn } from "../../three/wear";
import { hoverProps, onPart, type BombViewProps } from "../view";
import { BREAKER_COUNT, load, METER_MAX, OVERLOAD_AMPS, type BreakersAction, type BreakersState } from "./logic";

const METER_R = 0.052;
const METER_POS: [number, number] = [-0.03, 0.06];
/** Needle sweep: 0 A at -120°, METER_MAX at +120° (0° = straight up). */
const SWEEP = (240 * Math.PI) / 180;
const needleAngle = (amps: number) => SWEEP / 2 - (Math.min(amps, METER_MAX) / METER_MAX) * SWEEP;
const BREAKER_X = Array.from({ length: BREAKER_COUNT }, (_, i) => -0.1 + i * 0.04);
const BREAKER_Y = -0.04;

function meterTexture() {
  return makeCanvasTexture(512, 512, (ctx) => {
    const c = 256;
    ctx.fillStyle = "#ece4cc";
    ctx.beginPath();
    ctx.arc(c, c, 254, 0, Math.PI * 2);
    ctx.fill();
    const toCanvas = (amps: number) => -Math.PI / 2 - needleAngle(amps); // canvas angle (y down)
    // Hatched overload zone.
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, 225, toCanvas(OVERLOAD_AMPS), toCanvas(METER_MAX));
    ctx.arc(c, c, 160, toCanvas(METER_MAX), toCanvas(OVERLOAD_AMPS), true);
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = "#222";
    ctx.lineWidth = 5;
    for (let x = -512; x < 1024; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 512, 512);
      ctx.stroke();
    }
    ctx.restore();
    // Ticks every 1 A, labels every 5 A.
    for (let a = 0; a <= METER_MAX; a++) {
      const ang = toCanvas(a);
      const long = a % 5 === 0;
      ctx.strokeStyle = "#111";
      ctx.lineWidth = long ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(ang) * (long ? 180 : 200), c + Math.sin(ang) * (long ? 180 : 200));
      ctx.lineTo(c + Math.cos(ang) * 228, c + Math.sin(ang) * 228);
      ctx.stroke();
      if (long) {
        ctx.fillStyle = "#111";
        ctx.font = `bold 40px ${MONO_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(a), c + Math.cos(ang) * 140, c + Math.sin(ang) * 140);
      }
    }
    ctx.fillStyle = "#111";
    ctx.font = `bold 64px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("A", c, c + 150);
  });
}

function breakerFaceTexture() {
  return slotFaceTexture(128, 256, 50, 116, "#1f2122", (ctx) => {
    ctx.fillStyle = "#e6e1d2";
    ctx.font = `bold 40px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("I", 64, 32);
    ctx.fillText("O", 64, 226);
  });
}

function ratingTexture(amps: number) {
  return makeCanvasTexture(128, 64, (ctx) => {
    ctx.fillStyle = "#a9a494";
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = "#151515";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, `${amps} A`, 116, 44, MONO_FONT);
    ctx.fillText(`${amps} A`, 64, 34);
  });
}

function labelTexture(text: string) {
  return makeCanvasTexture(512, 64, (ctx) => {
    ctx.fillStyle = "#d8d2bf";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, text, 500, 44, MONO_FONT);
    ctx.fillText(text, 256, 34);
  });
}

function Breaker({ x, on, rating, onClick, active }: { x: number; on: boolean; rating: number; onClick: ReturnType<typeof onPart>; active: boolean }) {
  const face = useMemo(breakerFaceTexture, []);
  const plate = useMemo(() => ratingTexture(rating), [rating]);
  const lever = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = lever.current;
    if (!g) return;
    const target = on ? -0.55 : 0.55; // tilt up (I) or down (O)
    g.rotation.x += (target - g.rotation.x) * Math.min(1, dt * 25);
  });
  return (
    <group position={[x, BREAKER_Y, 0]}>
      <mesh position={[0, 0, 0.007]}>
        <boxGeometry args={[0.032, 0.062, 0.014]} />
        <Worn kind="plastic" color="#222426" seed={`brk${x}`} />
      </mesh>
      <mesh position={[0, 0, 0.0142]}>
        <planeGeometry args={[0.032, 0.062]} />
        <meshStandardMaterial map={face} roughness={0.5} />
      </mesh>
      {/* The lever pivots on an axle inside the slot: only its upper part comes out of the case. */}
      <group ref={lever} position={[0, 0, 0.009]} onClick={onClick} {...hoverProps(active)}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0035, 0.0035, 0.012, 16]} />
          <meshStandardMaterial color="#111" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0, 0.0135]} rotation={[Math.PI / 2, 0, 0]}>
          <RCyl args={[0.0058, 0.0048, 0.027, 0.0022, 20]} />
          <Worn kind="plastic" color="#d9d4c6" seed={`lev${x}`} />
        </mesh>
      </group>
      <mesh position={[0, -0.042, 0.0015]}>
        <planeGeometry args={[0.032, 0.016]} />
        <meshStandardMaterial map={plate} metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  );
}

export function BreakersBombView({ state, onAction, active }: BombViewProps<BreakersState, BreakersAction>) {
  const meter = useMemo(meterTexture, []);
  const armLabel = useMemo(() => labelTexture("ARMER LE SECTEUR"), []);
  const armFace = useMemo(() => slotFaceTexture(160, 200, 34, 150, "#2a2c2e"), []);
  const needle = useRef<THREE.Group>(null);
  const arm = useRef<THREE.Group>(null);
  const armT = useRef(0);
  const amps = load(state.values, state.on);
  useFrame((_, dt) => {
    if (needle.current) {
      const target = needleAngle(amps);
      needle.current.rotation.z += (target - needle.current.rotation.z) * Math.min(1, dt * 6);
    }
    armT.current = Math.max(0, armT.current - dt);
    // At rest the lever points up; arming pulls it down for a moment.
    if (arm.current) {
      const target = armT.current > 0 ? 0.75 : -0.6;
      arm.current.rotation.x += (target - arm.current.rotation.x) * Math.min(1, dt * 20);
    }
  });

  return (
    <group>
      {/* Ammeter */}
      <group position={[METER_POS[0], METER_POS[1], 0]}>
        <mesh position={[0, 0, 0.005]} rotation={[Math.PI / 2, 0, 0]}>
          <RCyl args={[METER_R + 0.0055, METER_R + 0.0065, 0.01, 0.0028, 64]} />
          <Worn kind="metal" color="#34363a" seed="meter" />
        </mesh>
        {/* Three screws hold the meter's bezel ring */}
        {[90, 210, 330].map((deg) => (
          <Screw
            key={deg}
            position={[Math.cos((deg * Math.PI) / 180) * (METER_R + 0.0025), Math.sin((deg * Math.PI) / 180) * (METER_R + 0.0025), 0.0102]}
            size={0.004}
          />
        ))}
        <mesh position={[0, 0, 0.0101]}>
          <circleGeometry args={[METER_R, 64]} />
          <meshStandardMaterial map={meter} roughness={0.6} />
        </mesh>
        <group ref={needle} position={[0, 0, 0.012]} rotation={[0, 0, needleAngle(amps)]}>
          <mesh position={[0, METER_R * 0.42, 0]}>
            <boxGeometry args={[0.0016, METER_R * 0.86, 0.001]} />
            <meshStandardMaterial color="#111" />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.004, 0.004, 0.003, 16]} />
            <meshStandardMaterial color="#111" />
          </mesh>
        </group>
        {/* Glass */}
        <mesh position={[0, 0, 0.0135]}>
          <circleGeometry args={[METER_R, 48]} />
          <meshPhysicalMaterial transparent opacity={0.12} roughness={0.05} metalness={0} clearcoat={1} />
        </mesh>
      </group>

      {/* ARMER lever */}
      <group position={[0.085, 0.06, 0]}>
        <mesh position={[0, 0, 0.005]}>
          <boxGeometry args={[0.04, 0.05, 0.01]} />
          <Worn kind="metal" color="#2a2c2e" seed="armbase" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.0101]}>
          <planeGeometry args={[0.04, 0.05]} />
          <meshStandardMaterial map={armFace} roughness={0.55} metalness={0.4} />
        </mesh>
        <Screw position={[0, 0.0222, 0.0102]} size={0.0045} />
        <Screw position={[0, -0.0222, 0.0102]} size={0.0045} />
        <group
          ref={arm}
          position={[0, 0, 0.006]}
          onClick={onPart(active, () => {
            armT.current = 0.45;
            onAction({ type: "arm" });
          })}
          {...hoverProps(active)}
        >
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.003, 0.003, 0.014, 16]} />
            <meshStandardMaterial color="#111" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <RCyl args={[0.0032, 0.0038, 0.04, 0.001, 16]} />
            <Worn kind="brushed" color="#c3bfb5" seed="armrod" />
          </mesh>
          <mesh position={[0, 0, 0.04]} rotation={[0, 0, Math.PI / 2]}>
            <RCyl args={[0.0068, 0.0075, 0.03, 0.003, 24]} />
            <Worn kind="plastic" color="#1a1a1a" seed="armknob" roughness={0.35} />
          </mesh>
        </group>
        <mesh position={[0, -0.035, 0.001]}>
          <planeGeometry args={[0.07, 0.01]} />
          <meshStandardMaterial map={armLabel} transparent />
        </mesh>
      </group>

      {state.values.map((v, i) => (
        <Breaker
          key={i}
          x={BREAKER_X[i] ?? 0}
          on={state.on[i] ?? false}
          rating={v}
          active={active}
          onClick={onPart(active, () => onAction({ type: "toggle", index: i }))}
        />
      ))}
    </group>
  );
}
