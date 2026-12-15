import { useMemo, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { playLever, playToggle } from "../../audio/sfx";
import { MONO_FONT, fitText, makeCanvasTexture, makeWornStencil } from "../../three/textures";
import { RCyl, Worn } from "../../three/wear";
import { ease, hoverProps, onPart, type BombViewProps } from "../view";
import { CHANNELS, type Row, type TapeAction, type TapeState } from "./logic";

const WIN: { x: number; y: number; w: number; h: number } = { x: -0.03, y: 0.055, w: 0.15, h: 0.05 };
const KEY_X = Array.from({ length: CHANNELS }, (_, i) => -0.1 + i * 0.033);
const KEY_Y = -0.04;

/**
 * One row of tape as seen in the window. Hole positions follow the tape: with the tape upside down
 * (rotated half a turn) the small feed hole sits between the 3rd and 4th hole, and the arrow is a ▼
 * on the other margin.
 */
function rowTexture(row: Row, reversed: boolean) {
  return makeCanvasTexture(512, 160, (ctx) => {
    ctx.fillStyle = "#e9dfc2";
    ctx.fillRect(0, 0, 512, 160);
    // Paper fibre
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = `rgba(120,95,55,${0.03 + ((i * 37) % 7) / 200})`;
      ctx.fillRect((i * 97) % 512, (i * 53) % 160, 2, 1);
    }
    const cx = (u: number) => 70 + (u / 78) * 372; // tape units → canvas x
    const hole = (u: number, r: number) => {
      ctx.fillStyle = "#0b0a08";
      ctx.beginPath();
      ctx.arc(cx(u), 80, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const holes = reversed ? [8, 22, 36, 56, 70] : [8, 22, 42, 56, 70];
    hole(reversed ? 46 : 32, 9); // feed hole
    row.forEach((h, i) => h && hole(holes[i]!, 26));
    ctx.fillStyle = "#2a251d";
    ctx.font = `bold 52px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(reversed ? "▼" : "▲", reversed ? 30 : 482, 82);
  });
}

/** End of tape triangle: rows of 1, 2, 3, 4 small holes, drawn in its own texture. */
function endTexture(reversed: boolean) {
  return makeCanvasTexture(512, 160, (ctx) => {
    ctx.fillStyle = "#e9dfc2";
    ctx.fillRect(0, 0, 512, 160);
    ctx.fillStyle = "#0b0a08";
    for (let r = 0; r < 4; r++)
      for (let k = 0; k <= r; k++) {
        const y = reversed ? 128 - r * 30 : 32 + r * 30;
        ctx.beginPath();
        ctx.arc(256 + (k - r / 2) * 30, y, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    ctx.fillStyle = "#2a251d";
    ctx.font = `bold 52px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(reversed ? "▼" : "▲", reversed ? 30 : 482, 82);
  });
}

/** Bevelled bezel with a rectangular opening, built once. */
let frameGeo: THREE.ExtrudeGeometry | null = null;
function frameGeometry() {
  if (frameGeo) return frameGeo;
  const rect = (w: number, h: number, r: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -h / 2);
    s.lineTo(w / 2 - r, -h / 2);
    s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    s.lineTo(w / 2, h / 2 - r);
    s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    s.lineTo(-w / 2 + r, h / 2);
    s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    s.lineTo(-w / 2, -h / 2 + r);
    s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return s;
  };
  const outer = rect(WIN.w + 0.03, WIN.h + 0.024, 0.004);
  outer.holes.push(rect(WIN.w, WIN.h, 0.0015));
  frameGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 3, curveSegments: 6 });
  return frameGeo;
}

function TapeWindow({ rows, cursor, reversed }: { rows: Row[]; cursor: number; reversed: boolean }) {
  // One continuous paper strip (5 rows + the end triangle, looping), scrolled behind the window by
  // moving the texture: the paper slides but never leaves its frame.
  const strip = useMemo(() => {
    const parts = [...rows.map((r) => rowTexture(r, reversed)), endTexture(reversed)];
    const tex = makeCanvasTexture(512, 160 * parts.length, (ctx) => {
      parts.forEach((p, i) => ctx.drawImage(p.image as HTMLCanvasElement, 0, i * 160));
    });
    parts.forEach((p) => p.dispose());
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1 / 6);
    return tex;
  }, [rows, reversed]);
  const pos = useRef(cursor);
  const target = useRef(cursor);
  const last = useRef(cursor);
  if (last.current !== cursor) {
    target.current += ((cursor - last.current + 9) % 6) - 3;
    last.current = cursor;
  }
  useFrame((_, dt) => {
    pos.current += (target.current - pos.current) * ease(14, dt);
    strip.offset.y = 1 - (pos.current + 1) / 6;
  });
  return (
    <group position={[WIN.x, WIN.y, 0]}>
      {/* Dark well behind the tape */}
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[WIN.w + 0.01, WIN.h + 0.012]} />
        <meshStandardMaterial color="#0c0b0a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[WIN.w - 0.004, WIN.h]} />
        <meshStandardMaterial map={strip} roughness={0.9} />
      </mesh>
      {/* Frame: one bevelled steel bezel around the window */}
      <mesh geometry={frameGeometry()} position={[0, 0, 0.002]}>
        <Worn kind="metal" color="#2c2e30" seed="tapeframe" />
      </mesh>
      {/* Glass */}
      <mesh position={[0, 0, 0.0085]}>
        <planeGeometry args={[WIN.w, WIN.h]} />
        <meshPhysicalMaterial color="#ffffff" transparent opacity={0.07} roughness={0.05} clearcoat={1} />
      </mesh>
    </group>
  );
}

function Crank({ cursor, active, onAction }: { cursor: number; active: boolean; onAction(a: TapeAction): void }) {
  const arm = useRef<THREE.Group>(null);
  const turns = useRef(0);
  const last = useRef(cursor);
  if (cursor !== last.current) {
    // Count the steps the way they were taken, so the crank keeps turning forward past the end.
    const d = ((cursor - last.current + 9) % 6) - 3;
    turns.current += d;
    last.current = cursor;
  }
  useFrame((_, dt) => {
    const g = arm.current;
    if (g) g.rotation.z += (-turns.current * (Math.PI / 3) - g.rotation.z) * ease(16, dt);
  });
  const turn = (delta: 1 | -1) =>
    onPart(active, (e: ThreeEvent<MouseEvent>) => {
      e.nativeEvent.preventDefault();
      playToggle();
      onAction({ type: "crank", delta });
    });
  return (
    <group position={[0.083, WIN.y, 0]}>
      <mesh position={[0, 0, 0.004]} rotation={[Math.PI / 2, 0, 0]}>
        <RCyl args={[0.015, 0.017, 0.008, 0.002, 40]} />
        <Worn kind="metal" color="#3b3d40" seed="crankhub" />
      </mesh>
      <group ref={arm} position={[0, 0, 0.009]} onClick={turn(1)} onContextMenu={turn(-1)} {...hoverProps(active)}>
        {/* Arm, bent away from the panel so the handle clears the hub */}
        <group rotation={[0.32, 0, 0]}>
          <RoundedBox args={[0.01, 0.042, 0.005]} radius={0.002} smoothness={2} position={[0, 0.019, 0]}>
            <Worn kind="brushed" color="#a7a399" seed="crankarm" />
          </RoundedBox>
          <group position={[0, 0.036, 0]} rotation={[-0.32, 0, 0]}>
            {/* Spindle then a fat turned grip */}
            <mesh position={[0, 0, 0.006]} rotation={[Math.PI / 2, 0, 0]}>
              <RCyl args={[0.0028, 0.0028, 0.012, 0.0008, 14]} />
              <Worn kind="brushed" color="#a7a399" seed="crankspindle" />
            </mesh>
            <mesh position={[0, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]}>
              <RCyl args={[0.0068, 0.0078, 0.026, 0.003, 22]} />
              <Worn kind="plastic" color="#191919" seed="crankknob" roughness={0.4} />
            </mesh>
          </group>
        </group>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <RCyl args={[0.0075, 0.0075, 0.007, 0.0015, 20]} />
          <Worn kind="brushed" color="#a7a399" seed="crankboss" />
        </mesh>
      </group>
    </group>
  );
}

function keyCapTexture(label: string) {
  return makeCanvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = "#d9d3c1";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#1c1a16";
    ctx.font = `bold ${label.length > 1 ? 20 : 64}px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 64, 68);
  });
}

/** Wide PERFORER key: the texture has the key's own proportions, so the letters are not stretched. */
function punchCapTexture() {
  return makeCanvasTexture(256, 128, (ctx) => {
    ctx.fillStyle = "#d9d3c1";
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = ctx.strokeStyle = "#1c1a16";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    fitText(ctx, "PERFORER", 232, 52, MONO_FONT);
    ctx.fillText("PERFORER", 128, 68);
    ctx.strokeText("PERFORER", 128, 68);
  });
}

/** Pin indicator above a channel key: ● when the punch pin is armed, ○ when not (shape, not colour). */
function pinTexture(armed: boolean) {
  return makeCanvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = "#121212";
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = ctx.fillStyle = "#ece6d6";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(32, 32, 18, 0, Math.PI * 2);
    if (armed) ctx.fill();
    else ctx.stroke();
  });
}
const PIN = { on: null as THREE.CanvasTexture | null, off: null as THREE.CanvasTexture | null };
const pin = (armed: boolean) => (armed ? (PIN.on ??= pinTexture(true)) : (PIN.off ??= pinTexture(false)));

function Key({ x, w, label, down, active, onClick, indicator = false }: { x: number; w: number; label: string; down: boolean; active: boolean; onClick: ReturnType<typeof onPart>; indicator?: boolean }) {
  const cap = useMemo(() => keyCapTexture(label), [label]);
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (g.current) g.current.position.z += ((down ? 0.0035 : 0.009) - g.current.position.z) * ease(30, dt);
  });
  return (
    <group position={[x, KEY_Y, 0]}>
      {indicator && (
        <mesh position={[0, 0.026, 0.0008]}>
          <planeGeometry args={[0.011, 0.011]} />
          <meshStandardMaterial map={pin(down)} roughness={0.6} />
        </mesh>
      )}
      {/* Guide well */}
      <mesh position={[0, 0, 0.002]}>
        <boxGeometry args={[w + 0.006, 0.03, 0.004]} />
        <Worn kind="metal" color="#1d1e1f" seed={`keywell${x}`} />
      </mesh>
      <group ref={g} position={[0, 0, 0.009]} onClick={onClick} {...hoverProps(active)}>
        <RoundedBox args={[w, 0.024, 0.01]} radius={0.002} smoothness={3}>
          <Worn kind="plastic" color="#d4cebc" seed={`key${x}`} roughness={0.5} />
        </RoundedBox>
        <mesh position={[0, 0, 0.00505]}>
          <planeGeometry args={[w - 0.004, 0.02]} />
          <meshStandardMaterial map={cap} roughness={0.55} />
        </mesh>
      </group>
    </group>
  );
}

/** The last punched row coming out of the punch; a wrong one is shown cut through. */
function PunchedRow({ row, ok }: { row: Row; ok: boolean }) {
  const tex = useMemo(
    () =>
      makeCanvasTexture(512, 128, (ctx) => {
        ctx.fillStyle = "#e9dfc2";
        ctx.fillRect(0, 0, 512, 128);
        ctx.fillStyle = "#0b0a08";
        const xs = [8, 22, 42, 56, 70];
        const cx = (u: number) => 70 + (u / 78) * 372;
        ctx.beginPath();
        ctx.arc(cx(32), 64, 8, 0, Math.PI * 2);
        ctx.fill();
        row.forEach((h, i) => {
          if (!h) return;
          ctx.beginPath();
          ctx.arc(cx(xs[i]!), 64, 22, 0, Math.PI * 2);
          ctx.fill();
        });
        if (!ok) {
          ctx.strokeStyle = "#1a1712";
          ctx.lineWidth = 8;
          ctx.setLineDash([18, 10]);
          ctx.beginPath();
          ctx.moveTo(20, 118);
          ctx.lineTo(492, 10);
          ctx.stroke();
        }
      }),
    [row, ok],
  );
  return (
    <mesh position={[-0.035, -0.095, 0.0025]}>
      <planeGeometry args={[0.13, 0.032]} />
      <meshStandardMaterial map={tex} roughness={0.9} />
    </mesh>
  );
}

export function TapeBombView({ state, onAction, active }: BombViewProps<TapeState, TapeAction>) {
  const punchLabel = useMemo(() => punchCapTexture(), []);
  const slotLabel = useMemo(() => makeWornStencil("BANDE D-5", { width: 256, height: 64, seed: "banded5" }), []);
  const punchKey = useRef<THREE.Group>(null);
  const pressT = useRef(0);
  useFrame((_, dt) => {
    pressT.current = Math.max(0, pressT.current - dt);
    if (punchKey.current) punchKey.current.position.z += ((pressT.current > 0 ? 0.0035 : 0.009) - punchKey.current.position.z) * ease(30, dt);
  });
  const last = state.punched.at(-1);
  return (
    <group>
      <TapeWindow rows={state.rows} cursor={state.cursor} reversed={state.reversed} />
      <mesh position={[WIN.x, WIN.y + 0.045, 0.0006]}>
        <planeGeometry args={[0.06, 0.015]} />
        <meshStandardMaterial map={slotLabel} transparent roughness={0.85} />
      </mesh>
      <Crank cursor={state.cursor} active={active} onAction={onAction} />

      {state.keys.map((down, i) => (
        <Key
          key={i}
          x={KEY_X[i]!}
          w={0.026}
          label={String(i + 1)}
          down={down}
          indicator
          active={active}
          onClick={onPart(active, () => {
            playToggle();
            onAction({ type: "key", channel: i });
          })}
        />
      ))}
      {/* PERFORER: a wide key that springs back */}
      <group position={[0.088, KEY_Y, 0]}>
        <mesh position={[0, 0, 0.002]}>
          <boxGeometry args={[0.048, 0.03, 0.004]} />
          <Worn kind="metal" color="#1d1e1f" seed="punchwell" />
        </mesh>
        <group
          ref={punchKey}
          position={[0, 0, 0.009]}
          onClick={onPart(active, () => {
            pressT.current = 0.25;
            playLever();
            onAction({ type: "punch" });
          })}
          {...hoverProps(active)}
        >
          <RoundedBox args={[0.042, 0.024, 0.01]} radius={0.002} smoothness={3}>
            <Worn kind="plastic" color="#d4cebc" seed="punchkey" roughness={0.5} />
          </RoundedBox>
          <mesh position={[0, 0, 0.00505]}>
            <planeGeometry args={[0.038, 0.02]} />
            <meshStandardMaterial map={punchLabel} roughness={0.55} />
          </mesh>
        </group>
      </group>

      {/* Output slot of the punch */}
      <RoundedBox args={[0.15, 0.01, 0.008]} radius={0.002} smoothness={2} position={[-0.035, -0.075, 0.004]}>
        <Worn kind="metal" color="#2c2e30" seed="punchslot" />
      </RoundedBox>
      {last && <PunchedRow row={last.row} ok={last.ok} />}
    </group>
  );
}
