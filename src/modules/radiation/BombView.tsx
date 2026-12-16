import { useEffect, useMemo, useRef, useState } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { playBarInsert, playGeiger, playToggle } from "../../audio/sfx";
import { Drums } from "../../three/Drums";
import { MONO_FONT, makeCanvasTexture, makeWornStencil } from "../../three/textures";
import { RCyl, Screw, Worn } from "../../three/wear";
import { ease, hoverProps, onPart, type BombViewProps } from "../view";
import { BARS, currentCode, level, NOTCHES, type Pattern, type RadiationAction, type RadiationState } from "./logic";

const GAUGE: [number, number] = [-0.015, 0.063];
const GAUGE_W = 0.19;
const GAUGE_H = 0.088;
/** Needle pivot, relative to the gauge centre. */
const PIVOT_Y = -0.038;
const NEEDLE_L = 0.068;
/** Needle sweep: 0 at the left (150°), 100 at the right (30°). */
const angleAt = (v: number) => (Math.PI * 5) / 6 - (v / 100) * ((Math.PI * 2) / 3);

const BAR_L = 0.072;
const BAR_Y = -0.055;
const barX = (i: number) => -0.092 + i * 0.025;
const SEG = BAR_L / NOTCHES;
const SLOT: [number, number] = [0.066, -0.078];
const COUNTER: [number, number] = [0.066, -0.016];

/** Gauge card: arc scale 0-100, the 80-100 band hatched (not just coloured), "RAYONNEMENT". */
function gaugeTexture() {
  const W = 760;
  const H = 352;
  return makeCanvasTexture(W, H, (ctx) => {
    ctx.fillStyle = "#e4ddcb";
    ctx.fillRect(0, 0, W, H);
    // Same geometry as the 3D needle: pivot and radius in canvas pixels.
    const k = W / GAUGE_W;
    const cx = W / 2;
    const cy = H / 2 - PIVOT_Y * k;
    const R = NEEDLE_L * k * 0.97;
    const toCanvas = (a: number) => -a; // canvas y points down
    // Hatched danger band, 80 → 100
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, toCanvas(angleAt(80)), toCanvas(angleAt(100)));
    ctx.arc(cx, cy, R - 34, toCanvas(angleAt(100)), toCanvas(angleAt(80)), true);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = "#d9b43a";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#16140f";
    ctx.lineWidth = 9;
    for (let x = -H; x < W; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.lineTo(x + H, 0);
      ctx.stroke();
    }
    ctx.restore();
    // Scale arc and ticks
    ctx.strokeStyle = "#16140f";
    ctx.fillStyle = "#16140f";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, R, toCanvas(angleAt(0)), toCanvas(angleAt(100)));
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let v = 0; v <= 100; v += 5) {
      const a = angleAt(v);
      const long = v % 20 === 0;
      ctx.lineWidth = long ? 5 : 2.5;
      const r2 = R + (long ? 22 : 12);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * R, cy - Math.sin(a) * R);
      ctx.lineTo(cx + Math.cos(a) * r2, cy - Math.sin(a) * r2);
      ctx.stroke();
      if (long) {
        ctx.font = `bold 30px ${MONO_FONT}`;
        ctx.fillText(String(v), cx + Math.cos(a) * (R + 46), cy - Math.sin(a) * (R + 46));
      }
    }
    ctx.font = `bold 30px ${MONO_FONT}`;
    ctx.fillText("RAYONNEMENT", cx, cy - R * 0.42);
    ctx.font = `bold 22px ${MONO_FONT}`;
    ctx.fillText("mR/h × 10", cx, cy - R * 0.42 + 30);
  });
}

function label(text: string, w = 256, size = 30) {
  return makeCanvasTexture(w, 48, (ctx) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${size}px ${MONO_FONT}`;
    ctx.fillStyle = "#d8d2c2";
    ctx.fillText(text, w / 2, 26);
  });
}

function Gauge({ state }: { state: RadiationState }) {
  const face = useMemo(gaugeTexture, []);
  const needle = useRef<THREE.Group>(null);
  const shown = useRef(0);
  const latest = useRef(state);
  latest.current = state;
  // Geiger clicks, more and more frequent as the needle climbs (sound only, no game effect).
  const nextClick = useRef(0);
  const n = useRef(0);
  useFrame(({ clock }, dt) => {
    const v = level(latest.current);
    shown.current += (v - shown.current) * ease(v < shown.current ? 2.5 : 8, dt);
    if (needle.current) {
      const t = clock.elapsedTime;
      const jitter = v > 0 ? Math.sin(t * 23) * 0.6 + Math.sin(t * 9.7) * 0.4 : 0;
      needle.current.rotation.z = angleAt(Math.min(102, shown.current + jitter)) - Math.PI / 2;
    }
    if (latest.current.rising) {
      const t = clock.elapsedTime;
      if (t >= nextClick.current) {
        playGeiger();
        const rate = 1.5 + 22 * (v / 100) ** 2;
        const r = Math.abs(Math.sin(++n.current * 12.9898) * 43758.5453) % 1;
        nextClick.current = t + (0.3 + r * 1.4) / rate;
      }
    }
  });
  return (
    <group position={[GAUGE[0], GAUGE[1], 0]}>
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[GAUGE_W, GAUGE_H]} />
        <meshStandardMaterial map={face} roughness={0.85} />
      </mesh>
      <group ref={needle} position={[0, PIVOT_Y, 0.0026]}>
        <mesh position={[0, NEEDLE_L / 2 - 0.006, 0]}>
          <boxGeometry args={[0.0012, NEEDLE_L, 0.0006]} />
          <meshStandardMaterial color="#111" roughness={0.5} />
        </mesh>
        {/* Counterweight */}
        <mesh position={[0, -0.009, 0]}>
          <boxGeometry args={[0.004, 0.008, 0.0008]} />
          <meshStandardMaterial color="#111" roughness={0.5} />
        </mesh>
      </group>
      <mesh position={[0, PIVOT_Y, 0.0034]} rotation={[Math.PI / 2, 0, 0]}>
        <RCyl args={[0.0035, 0.0035, 0.002, 0.0008, 20]} />
        <Worn kind="metal" color="#8d8a82" seed="rad-pivot" metalness={0.9} roughness={0.3} />
      </mesh>
      {/* Bezel */}
      {[
        [0, GAUGE_H / 2 + 0.002, GAUGE_W + 0.008, 0.004],
        [0, -GAUGE_H / 2 - 0.002, GAUGE_W + 0.008, 0.004],
        [-GAUGE_W / 2 - 0.002, 0, 0.004, GAUGE_H],
        [GAUGE_W / 2 + 0.002, 0, 0.004, GAUGE_H],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x!, y!, 0.003]} castShadow>
          <boxGeometry args={[w!, h!, 0.006]} />
          <Worn kind="metal" color="#2e2f2c" seed="rad-bezel" metalness={0.75} roughness={0.45} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.0058]}>
        <planeGeometry args={[GAUGE_W, GAUGE_H]} />
        <meshPhysicalMaterial transparent opacity={0.1} roughness={0.05} clearcoat={1} color="#e6eeec" depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Absorber bar: a steel core with teeth along its right edge; a notch is a missing tooth.
 * Notch positions are read from the handle (top) down.
 */
function BarBody({ pattern, seed }: { pattern: Pattern; seed: string }) {
  // Light, satin steel so the outline of the teeth reads well against the dark plate.
  const mat = <Worn kind="brushed" color="#c4c0b5" seed={seed} metalness={0.55} roughness={0.42} />;
  return (
    <group>
      <mesh position={[-0.0025, 0, 0]} castShadow>
        <boxGeometry args={[0.007, BAR_L, 0.006]} />
        {mat}
      </mesh>
      {pattern.map((notched, k) =>
        notched ? null : (
          <mesh key={k} position={[0.0035, BAR_L / 2 - SEG * (k + 0.5), 0]} castShadow>
            <boxGeometry args={[0.005, SEG * 1.002, 0.006]} />
            {mat}
          </mesh>
        ),
      )}
      {/* Handle ring at the top */}
      <mesh position={[0, BAR_L / 2 + 0.006, 0]}>
        <torusGeometry args={[0.0045, 0.0014, 10, 24]} />
        <Worn kind="metal" color="#55534d" seed={`${seed}h`} metalness={0.8} roughness={0.45} />
      </mesh>
    </group>
  );
}

function RackBar({ i, pattern, held, hidden, active, onTake }: { i: number; pattern: Pattern; held: boolean; hidden: boolean; active: boolean; onTake(): void }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!ref.current) return;
    const k = ease(12, dt);
    // In the hand: pulled up out of its socket and towards the player, slightly tilted.
    ref.current.position.z += ((held ? 0.024 : 0.004) - ref.current.position.z) * k;
    ref.current.position.y += ((held ? BAR_Y + 0.016 : BAR_Y) - ref.current.position.y) * k;
    ref.current.rotation.z += ((held ? -0.14 : 0) - ref.current.rotation.z) * k;
  });
  return (
    <group ref={ref} position={[barX(i), BAR_Y, 0.004]} visible={!hidden} onClick={onPart(active, onTake)} {...hoverProps(active)}>
      <BarBody pattern={pattern} seed={`rad-bar${i}`} />
    </group>
  );
}

/**
 * Bar flying from the rack to the sleeve: it swings round to point into the socket, then plunges in
 * (the sleeve and the plate hide what has gone in). Then it is back on the rack.
 */
function InsertingBar({ from, pattern, onDone }: { from: number; pattern: Pattern; onDone(): void }) {
  const ref = useRef<THREE.Group>(null);
  const t = useRef(0);
  const done = useRef(false);
  useFrame((_, dt) => {
    if (!ref.current) return;
    t.current += Math.min(dt, 1 / 30);
    const fly = Math.min(1, t.current / 0.3);
    const s = fly * fly * (3 - 2 * fly);
    const sink = Math.max(0, Math.min(1, (t.current - 0.32) / 0.32));
    const socketZ = 0.0185 + BAR_L / 2 + 0.004;
    ref.current.position.set(
      barX(from) + (SLOT[0] - barX(from)) * s,
      BAR_Y + (SLOT[1] - BAR_Y) * s,
      0.024 + (socketZ - 0.024) * s - sink * (BAR_L + 0.004),
    );
    ref.current.rotation.x = (Math.PI / 2) * s;
    if (t.current > 0.7 && !done.current) {
      done.current = true;
      onDone();
    }
  });
  return (
    <group ref={ref}>
      <BarBody pattern={pattern} seed={`rad-bar${from}`} />
    </group>
  );
}

export function RadiationBombView({ state, onAction, active }: BombViewProps<RadiationState, RadiationAction>) {
  const rackLabel = useMemo(
    () =>
      makeCanvasTexture(512, 64, (ctx) => {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `bold 40px ${MONO_FONT}`;
        ctx.fillStyle = "#d8d2c2";
        for (let i = 0; i < BARS; i++) ctx.fillText(String(i + 1), ((barX(i) + 0.105) / 0.1) * 512, 34);
      }),
    [],
  );
  const isoLabel = useMemo(() => label("ISOTOPE"), []);
  const slotLabel = useMemo(() => label("INSÉRER"), []);
  const stencil = useMemo(() => makeWornStencil("ABSORPTION", { width: 512, height: 96, color: "rgba(215,208,190,0.75)", seed: "rad" }), []);
  const [inserting, setInserting] = useState<number | null>(null);

  // A bar in the hand goes back to the rack when the camera leaves the module.
  useEffect(() => {
    if (!active && state.held !== null) onAction({ type: "release" });
  }, [active, state.held, onAction]);

  const code = state.rising ? String(currentCode(state)) : "00";

  return (
    <group>
      <Gauge state={state} />

      {/* Rack: a rail with four sockets, numbers stamped below */}
      <RoundedBox args={[0.1, 0.012, 0.008]} radius={0.002} smoothness={3} position={[-0.055, BAR_Y - BAR_L / 2 - 0.004, 0.004]} castShadow>
        <Worn kind="metal" color="#3a3b36" seed="rad-rack" metalness={0.7} roughness={0.5} />
      </RoundedBox>
      <mesh position={[-0.055, BAR_Y - BAR_L / 2 - 0.004, 0.0082]}>
        <planeGeometry args={[0.1, 0.0125]} />
        <meshStandardMaterial map={rackLabel} transparent roughness={0.8} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      {state.bars.map((p, i) => (
        <RackBar
          key={i}
          i={i}
          pattern={p}
          held={state.held === i}
          hidden={inserting === i}
          active={active && inserting === null}
          onTake={() => {
            playToggle();
            onAction({ type: "take", bar: i });
          }}
        />
      ))}
      {inserting !== null && <InsertingBar from={inserting} pattern={state.bars[inserting]!} onDone={() => setInserting(null)} />}

      <Drums value={code} position={[COUNTER[0], COUNTER[1], 0]} h={0.018} label={isoLabel} />

      {/* Insertion sleeve: a block with a slit on top */}
      <group
        position={[SLOT[0], SLOT[1], 0]}
        onClick={onPart(active && inserting === null, () => {
          if (state.held === null) return;
          setInserting(state.held);
          playBarInsert();
          onAction({ type: "insert" });
        })}
        {...hoverProps(active && state.held !== null)}
      >
        <RoundedBox args={[0.06, 0.024, 0.018]} radius={0.003} smoothness={3} position={[0, 0, 0.009]} castShadow>
          <Worn kind="metal" color="#3d3e38" seed="rad-sleeve" metalness={0.7} roughness={0.45} />
        </RoundedBox>
        {/* Socket facing the player, with a bright steel lip */}
        <mesh position={[0, 0.004, 0.0183]}>
          <planeGeometry args={[0.016, 0.009]} />
          <meshStandardMaterial color="#030303" roughness={1} />
        </mesh>
        {[
          [0, 0.0095, 0.018, 0.0012],
          [0, -0.0015, 0.018, 0.0012],
          [-0.0084, 0.004, 0.0012, 0.0098],
          [0.0084, 0.004, 0.0012, 0.0098],
        ].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x!, y!, 0.0186]}>
            <boxGeometry args={[w!, h!, 0.0008]} />
            <meshStandardMaterial color="#a19e95" metalness={0.8} roughness={0.35} />
          </mesh>
        ))}
        <mesh position={[0, -0.0065, 0.0182]}>
          <planeGeometry args={[0.05, 0.009]} />
          <meshStandardMaterial map={slotLabel} transparent roughness={0.8} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
        <Screw position={[-0.024, 0.004, 0.018]} size={0.006} />
        <Screw position={[0.024, 0.004, 0.018]} size={0.006} />
      </group>
      <mesh position={[SLOT[0], -0.108, 0.0004]}>
        <planeGeometry args={[0.06, 0.0115]} />
        <meshStandardMaterial map={stencil} transparent roughness={0.8} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
}
