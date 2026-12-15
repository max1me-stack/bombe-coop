import { useMemo, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { playLever, playToggle } from "../../audio/sfx";
import {
  MONO_FONT,
  makeCanvasTexture,
  makeWornStencil,
} from "../../three/textures";
import { RCyl, Worn } from "../../three/wear";
import { ease, hoverProps, onPart, type BombViewProps } from "../view";
import {
  FIGURES,
  figurePoint,
  POSITIONS,
  type Figure,
  type ScopeAction,
  type ScopeState,
} from "./logic";

const SCREEN_R = 0.07;
const SCREEN_POS: [number, number] = [-0.04, 0.02];
const KNOB_X = 0.088;
const KNOB_Y = { x: 0.046, y: -0.028 } as const;
/** Switches are drawn a little smaller than first designed, to fit the label above each one. */
const KNOB_SCALE = 0.95;
/** Switch position n (1-6) → angle, spread over 150° around the top, clockwise. */
const knobAngle = (n: number) =>
  (((n - 1) / (POSITIONS - 1)) * 150 - 75) * (-Math.PI / 180);
const CIRCLE: Figure = { p: 1, q: 1, open: false };

/** Engraved graticule, drawn once. The trace is drawn on top of it every frame. */
function drawGraticule(ctx: CanvasRenderingContext2D, S: number) {
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "#0d1f14");
  g.addColorStop(1, "#040906");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = "rgba(150, 190, 160, 0.22)";
  ctx.lineWidth = 1.5;
  for (let i = 1; i < 8; i++) {
    const v = (i * S) / 8;
    ctx.beginPath();
    ctx.moveTo(v, 0);
    ctx.lineTo(v, S);
    ctx.moveTo(0, v);
    ctx.lineTo(S, v);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(150, 190, 160, 0.35)";
  for (let i = 0; i <= 40; i++) {
    const v = (i * S) / 40;
    ctx.beginPath();
    ctx.moveTo(v, S / 2 - 4);
    ctx.lineTo(v, S / 2 + 4);
    ctx.moveTo(S / 2 - 4, v);
    ctx.lineTo(S / 2 + 4, v);
    ctx.stroke();
  }
}

/** Phosphor screen: a canvas redrawn ~30 times a second, with a slight tremble of the trace. */
function Screen({ figure, solved }: { figure: Figure; solved: boolean }) {
  const S = 256;
  const [canvas, ctx, tex, grid] = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = document.createElement("canvas");
    g.width = g.height = S;
    drawGraticule(g.getContext("2d")!, S);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return [c, c.getContext("2d")!, t, g] as const;
  }, []);
  const clock = useRef(0);
  const acc = useRef(1);
  useFrame((_, dt) => {
    clock.current += dt;
    acc.current += dt;
    if (acc.current < 1 / 30) return;
    acc.current = 0;
    const f = solved ? CIRCLE : figure;
    const time = clock.current;
    ctx.drawImage(grid, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineJoin = "round";
    const trace = (width: number, alpha: number) => {
      ctx.strokeStyle = `rgba(120, 255, 160, ${alpha})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let k = 0; k <= 400; k++) {
        const u = k / 400;
        const [x, y] = figurePoint(f, u);
        // Tremble: a slow wobble of the amplitude plus a little noise along the trace.
        const wob =
          1 +
          0.012 * Math.sin(time * 7 + u * 40) +
          (solved ? 0 : 0.008 * Math.sin(time * 23 + u * 311));
        const px = S / 2 + x * S * 0.33 * wob;
        const py = S / 2 - y * S * 0.33 * wob;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    trace(9, 0.12); // halo
    trace(4, 0.3);
    trace(1.8, 0.95); // core
    ctx.restore();
    tex.needsUpdate = true;
  });
  void canvas;
  return (
    <mesh position={[0, 0, 0.004]}>
      <circleGeometry args={[SCREEN_R, 64]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

function knobDialTexture() {
  return makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#1d1f20";
    ctx.beginPath();
    ctx.arc(128, 128, 127, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e6e1d2";
    ctx.strokeStyle = "#e6e1d2";
    ctx.font = `bold 34px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let n = 1; n <= POSITIONS; n++) {
      // Canvas y points down: angle measured from the top, clockwise.
      const a = -knobAngle(n) - Math.PI / 2;
      ctx.fillText(String(n), 128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 66, 128 + Math.sin(a) * 66);
      ctx.lineTo(128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80);
      ctx.stroke();
    }
  });
}

function Knob({
  axis,
  value,
  active,
  onAction,
}: {
  axis: "x" | "y";
  value: number;
  active: boolean;
  onAction(a: ScopeAction): void;
}) {
  const dial = useMemo(knobDialTexture, []);
  const label = useMemo(
    () =>
      makeWornStencil(axis === "x" ? "VOIE X" : "VOIE Y", {
        width: 256,
        height: 64,
        seed: `voie${axis}`,
      }),
    [axis],
  );
  const knob = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = knob.current;
    if (g) g.rotation.z += (knobAngle(value) - g.rotation.z) * ease(30, dt);
  });
  const turn = (delta: 1 | -1) =>
    onPart(active, (e: ThreeEvent<MouseEvent>) => {
      e.nativeEvent.preventDefault();
      playToggle();
      onAction({ type: "knob", axis, delta });
    });
  return (
    <group position={[KNOB_X, KNOB_Y[axis], 0]}>
      <group scale={KNOB_SCALE}>
        <mesh position={[0, 0, 0.0008]}>
          <circleGeometry args={[0.031, 48]} />
          <meshStandardMaterial map={dial} roughness={0.6} />
        </mesh>
        {/* Bar knob: a skirt and a ridge with a white index line */}
        <group
          ref={knob}
          rotation={[0, 0, knobAngle(value)]}
          onClick={turn(1)}
          onContextMenu={turn(-1)}
          {...hoverProps(active)}
        >
          <mesh position={[0, 0, 0.005]} rotation={[Math.PI / 2, 0, 0]}>
            <RCyl args={[0.017, 0.018, 0.008, 0.0015, 32]} />
            <Worn
              kind="plastic"
              color="#151617"
              seed={`skirt${axis}`}
              roughness={0.4}
            />
          </mesh>
          <RoundedBox
            args={[0.009, 0.036, 0.012]}
            radius={0.003}
            smoothness={3}
            position={[0, 0, 0.012]}
          >
            <Worn
              kind="plastic"
              color="#1b1c1d"
              seed={`ridge${axis}`}
              roughness={0.35}
            />
          </RoundedBox>
          <mesh position={[0, 0.011, 0.01805]}>
            <planeGeometry args={[0.0016, 0.012]} />
            <meshStandardMaterial color="#efeadb" roughness={0.6} />
          </mesh>
        </group>
      </group>
      <mesh position={[0, 0.0375, 0.0006]}>
        <planeGeometry args={[0.05, 0.0125]} />
        <meshStandardMaterial map={label} transparent roughness={0.85} />
      </mesh>
    </group>
  );
}

export function ScopeBombView({
  state,
  onAction,
  active,
}: BombViewProps<ScopeState, ScopeAction>) {
  const figure = FIGURES[state.figure] ?? CIRCLE;
  const syncLabel = useMemo(
    () =>
      makeWornStencil("SYNCHRO", { width: 256, height: 64, seed: "synchro" }),
    [],
  );
  const button = useRef<THREE.Mesh>(null);
  const pressT = useRef(0);
  useFrame((_, dt) => {
    pressT.current = Math.max(0, pressT.current - dt);
    if (button.current) {
      const target = pressT.current > 0 ? 0.004 : 0.009;
      button.current.position.z +=
        (target - button.current.position.z) * ease(30, dt);
    }
  });
  const bezel = useMemo(() => {
    const R = SCREEN_R;
    const v = (r: number, h: number) => new THREE.Vector2(r, h);
    const g = new THREE.LatheGeometry(
      [
        v(R + 0.012, 0),
        v(R + 0.011, 0.004),
        v(R + 0.009, 0.012),
        v(R + 0.005, 0.014),
        v(R + 0.001, 0.012),
        v(R - 0.001, 0.004),
      ],
      96,
    );
    g.computeVertexNormals();
    return g;
  }, []);

  return (
    <group>
      {/* Screen: deep bezel, phosphor face, flat glass */}
      <group position={[SCREEN_POS[0], SCREEN_POS[1], 0]}>
        <mesh geometry={bezel} rotation={[Math.PI / 2, 0, 0]}>
          <Worn kind="metal" color="#2b2d30" seed="scopebezel" />
        </mesh>
        <Screen figure={figure} solved={state.solved} />
        <mesh position={[0, 0, 0.009]}>
          <circleGeometry args={[SCREEN_R + 0.001, 64]} />
          <meshPhysicalMaterial
            color="#ffffff"
            transparent
            opacity={0.08}
            roughness={0.05}
            clearcoat={1}
            clearcoatRoughness={0.03}
          />
        </mesh>
      </group>

      <Knob axis="x" value={state.x} active={active} onAction={onAction} />
      <Knob axis="y" value={state.y} active={active} onAction={onAction} />

      {/* SYNCHRO push button in a collar */}
      <group position={[KNOB_X, -0.078, 0]}>
        <mesh position={[0, 0, 0.003]} rotation={[Math.PI / 2, 0, 0]}>
          <RCyl args={[0.014, 0.015, 0.006, 0.0015, 32]} />
          <Worn kind="metal" color="#3a3c3f" seed="synccollar" />
        </mesh>
        <mesh
          ref={button}
          position={[0, 0, 0.009]}
          rotation={[Math.PI / 2, 0, 0]}
          onClick={onPart(active, () => {
            pressT.current = 0.25;
            playLever();
            onAction({ type: "sync" });
          })}
          {...hoverProps(active)}
        >
          <RCyl args={[0.0105, 0.0105, 0.008, 0.0025, 32]} />
          <Worn
            kind="plastic"
            color="#d8d2c0"
            seed="syncbtn"
            roughness={0.45}
          />
        </mesh>
        <mesh position={[0, -0.024, 0.0006]}>
          <planeGeometry args={[0.05, 0.0125]} />
          <meshStandardMaterial map={syncLabel} transparent roughness={0.85} />
        </mesh>
      </group>
    </group>
  );
}
