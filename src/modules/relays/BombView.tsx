import { useEffect, useMemo, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { playRelay } from "../../audio/sfx";
import { MONO_FONT, makeCanvasTexture } from "../../three/textures";
import { RCyl, Screw, Worn } from "../../three/wear";
import { ease, frameStep, hoverProps, onPart, type BombViewProps } from "../view";
import { isClosed, RELAYS, type RelaysAction, type RelaysState } from "./logic";

const PITCH = 0.078;
const relayPos = (i: number): [number, number] => [((i % 3) - 1) * PITCH, 0.074 - Math.floor(i / 3) * PITCH];
const BOX: [number, number, number] = [0.064, 0.07, 0.012];
const WIN_Y = 0.013;
const BTN_Y = -0.017;

/**
 * Little cathode-ray display: I glows bright white, O is a dimmer grey, both drawn as phosphor
 * characters with scan lines and a soft halo.
 */
const screens = new Map<string, THREE.CanvasTexture>();
function screenTexture(letter: "I" | "O" | "") {
  let t = screens.get(letter);
  if (!t) {
    t = makeCanvasTexture(128, 96, (ctx) => {
      const bg = ctx.createRadialGradient(64, 48, 10, 64, 48, 80);
      bg.addColorStop(0, "#1c1f1f");
      bg.addColorStop(1, "#070808");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 128, 96);
      if (letter) {
        const bright = letter === "I";
        ctx.font = `bold 70px ${MONO_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = bright ? "rgba(255,255,255,0.95)" : "rgba(160,165,165,0.7)";
        ctx.shadowBlur = bright ? 16 : 9;
        ctx.fillStyle = bright ? "#ffffff" : "#8d9292";
        ctx.fillText(letter, 64, 51);
        ctx.shadowBlur = 0;
      }
      // Scan lines
      for (let y = 0; y < 96; y += 3) {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(0, y, 128, 1);
      }
      // Curved glass vignette
      const v = ctx.createRadialGradient(64, 48, 30, 64, 48, 78);
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(1, "rgba(0,0,0,0.6)");
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, 128, 96);
    });
    screens.set(letter, t);
  }
  return t;
}

const numbers = new Map<number, THREE.CanvasTexture>();
function numberTexture(n: number) {
  let t = numbers.get(n);
  if (!t) {
    t = makeCanvasTexture(64, 64, (ctx) => {
      ctx.font = `bold 46px ${MONO_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillText(String(n), 33, 35);
      ctx.fillStyle = "#e4dfd2";
      ctx.fillText(String(n), 32, 33);
    });
    numbers.set(n, t);
  }
  return t;
}

/**
 * One relay: moulded case, a flag that flips over in its window, a push button.
 * `delay` holds the flag's flip back a little so a cascade can be followed relay by relay.
 */
function Relay({ i, closed, delay, active, onPress }: { i: number; closed: boolean; delay: number; active: boolean; onPress(): void }) {
  const [x, y] = relayPos(i);
  const screen = useRef<THREE.MeshStandardMaterial>(null);
  const btn = useRef<THREE.Mesh>(null);
  const pressT = useRef(0);
  const shown = useRef(closed);
  const wait = useRef(0);
  const last = useRef(closed);
  if (closed !== last.current) {
    last.current = closed;
    wait.current = delay;
  }
  useFrame((_, dt) => {
    const step = frameStep(dt);
    if (wait.current > 0) wait.current -= step;
    else shown.current = last.current;
    // The tube blanks for an instant while the relay switches, then shows the new state.
    const m = screen.current;
    if (m) {
      const tex = screenTexture(wait.current > 0 && wait.current < 0.06 ? "" : shown.current ? "I" : "O");
      if (m.map !== tex) {
        m.map = tex;
        m.emissiveMap = tex;
        m.needsUpdate = true;
      }
    }
    pressT.current = Math.max(0, pressT.current - step);
    if (btn.current) {
      const z = pressT.current > 0 ? 0.0055 : 0.009;
      btn.current.position.z += (z - btn.current.position.z) * ease(30, dt);
    }
  });
  return (
    <group position={[x, y, 0]}>
      <RoundedBox args={BOX} radius={0.003} smoothness={3} position={[0, 0, BOX[2] / 2]}>
        <Worn kind="plastic" color="#2b2724" seed={`relay${i}`} roughness={0.5} />
      </RoundedBox>
      <mesh position={[-0.022, 0.026, BOX[2] + 0.0002]}>
        <planeGeometry args={[0.014, 0.014]} />
        <meshStandardMaterial map={numberTexture(i + 1)} transparent roughness={0.7} />
      </mesh>
      {/* Flag window: dark recess, flag, small glass */}
      <mesh position={[0, WIN_Y, BOX[2] + 0.0001]}>
        <planeGeometry args={[0.03, 0.024]} />
        <meshStandardMaterial color="#050505" roughness={0.9} />
      </mesh>
      {/* Display tube face */}
      <mesh position={[0, WIN_Y, BOX[2] + 0.0006]}>
        <planeGeometry args={[0.0296, 0.0236]} />
        <meshStandardMaterial ref={screen} map={screenTexture(closed ? "I" : "O")} emissive="#ffffff" emissiveMap={screenTexture(closed ? "I" : "O")} emissiveIntensity={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, WIN_Y, BOX[2] + 0.0019]}>
        <planeGeometry args={[0.03, 0.024]} />
        <meshPhysicalMaterial color="#ffffff" transparent opacity={0.08} roughness={0.05} clearcoat={1} />
      </mesh>
      {/* Bezel round the window */}
      {[
        [0, 0.0128, 0.032, 0.0016],
        [0, -0.0128, 0.032, 0.0016],
        [0.0158, 0, 0.0016, 0.0272],
        [-0.0158, 0, 0.0016, 0.0272],
      ].map(([bx, by, w, h], k) => (
        <mesh key={k} position={[bx!, WIN_Y + by!, BOX[2] + 0.0012]}>
          <boxGeometry args={[w!, h!, 0.0024]} />
          <Worn kind="metal" color="#7d7a72" seed={`bez${i}${k}`} />
        </mesh>
      ))}
      {/* Push button in a collar */}
      <mesh position={[0, BTN_Y, BOX[2] + 0.0008]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.0125, 0.0125, 0.0016, 28]} />
        <Worn kind="metal" color="#55575a" seed={`col${i}`} />
      </mesh>
      <mesh
        ref={btn}
        position={[0, BTN_Y, 0.009]}
        rotation={[Math.PI / 2, 0, 0]}
        onClick={onPart(active, () => {
          pressT.current = 0.15;
          onPress();
        })}
        {...hoverProps(active)}
      >
        <RCyl args={[0.0098, 0.0102, 0.012, 0.0025, 28]} />
        <Worn kind="plastic" color="#d9d4c6" seed={`btn${i}`} roughness={0.4} />
      </mesh>
    </group>
  );
}

export function RelaysBombView({ state, onAction, active }: BombViewProps<RelaysState, RelaysAction>) {
  const pressed = useRef<number | null>(null);
  const prev = useRef(state.closed);
  // Cascade timing: the pressed relay first, the relays wired to it one after the other.
  const delays = useMemo(() => {
    const changed = prev.current ^ state.closed;
    const out = Array.from({ length: RELAYS }, () => 0);
    let k = 1;
    for (let i = 0; i < RELAYS; i++) {
      if (!(changed & (1 << i))) continue;
      out[i] = i === pressed.current ? 0 : 0.09 * k++;
    }
    return out;
  }, [state.closed]);
  useEffect(() => {
    const changed = prev.current ^ state.closed;
    prev.current = state.closed;
    for (let i = 0; i < RELAYS; i++) if (changed & (1 << i)) playRelay(delays[i]);
    pressed.current = null;
  }, [state.closed, delays]);
  return (
    // Scaled down to clear the solved lamp in the top right corner of the slot.
    <group scale={0.86} position={[-0.006, -0.008, 0]}>
      {/* Mounting rails */}
      {[0, 1, 2].map((r) => (
        <mesh key={r} position={[0, relayPos(r * 3)[1], 0.0012]}>
          <boxGeometry args={[0.24, 0.016, 0.0024]} />
          <Worn kind="metal" color="#6d6f70" seed={`rail${r}`} />
        </mesh>
      ))}
      {[-1, 1].flatMap((s) => [0, 1, 2].map((r) => <Screw key={`${s}${r}`} position={[s * 0.115, relayPos(r * 3)[1], 0.0026]} size={0.006} />))}
      {Array.from({ length: RELAYS }, (_, i) => (
        <Relay
          key={i}
          i={i}
          closed={isClosed(state.closed, i)}
          delay={delays[i] ?? 0}
          active={active}
          onPress={() => {
            pressed.current = i;
            onAction({ type: "press", relay: i });
          }}
        />
      ))}
    </group>
  );
}
