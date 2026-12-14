import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { Bomb, Slot } from "../core/types";
import { getModule } from "../modules/registry";
import { enableShadows, RCyl, Screw, Worn } from "./wear";
import { CRATE, SLOT_SIZE, slotPlacement } from "./layout";
import { drawTimer, makeCanvasTexture, makePaintTextures, makePlateTexture, makeStencilTexture, makeTimerCanvas } from "./textures";

export const slotKey = (s: Slot) => `${s.face}:${s.position}`;

interface CrateProps {
  bomb: Bomb;
  timeText: string;
  strikes: number;
  maxStrikes: number;
  solved: ReadonlySet<number>;
  selected: string | null;
  onSelectSlot(slot: Slot): void;
  moduleStates: readonly unknown[];
  onModuleAction(index: number, action: unknown): void;
}

const steel = { color: "#3b3d3e", metalness: 0.85, roughness: 0.42 } as const;
const darkSteel = { color: "#232425", metalness: 0.8, roughness: 0.5 } as const;

/**
 * Module status lamp: a small steel housing screwed to the plate, a chrome bezel and a domed glass lens.
 * The symbol under the glass says the state (○ to do, ✓ neutralised); it lights up once solved.
 */
/** Lamp symbol, drawn as strokes so it fills the lens: ○ = to do, ✓ = neutralised. */
function makeStatusTexture(solved: boolean): THREE.CanvasTexture {
  return makeCanvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = solved ? "#2f6b35" : "#1a1a1a";
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "#f1eee6";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 13;
    ctx.beginPath();
    if (solved) {
      ctx.moveTo(30, 66);
      ctx.lineTo(54, 90);
      ctx.lineTo(100, 38);
    } else {
      ctx.arc(64, 64, 36, 0, Math.PI * 2);
    }
    ctx.stroke();
  });
}

function StatusLamp({ texture, solved, position }: { texture: THREE.Texture; solved: boolean; position: [number, number, number] }) {
  return (
    <group position={position}>
      <RoundedBox args={[0.03, 0.03, 0.006]} radius={0.0018} smoothness={3} position={[0, 0, 0.003]}>
        <Worn kind="metal" color="#2c2e30" seed={`lamp${position.join()}`} roughness={0.55} />
      </RoundedBox>
      {/* Bezel */}
      <mesh position={[0, 0, 0.0068]}>
        <torusGeometry args={[0.0088, 0.0016, 12, 40]} />
        <Worn kind="brushed" color="#c9c6be" seed="lampbezel" />
      </mesh>
      {/* Symbol plate under the glass */}
      <mesh position={[0, 0, 0.0062]}>
        <circleGeometry args={[0.0085, 32]} />
        <meshStandardMaterial map={texture} emissiveMap={texture} emissive="#ffffff" emissiveIntensity={solved ? 0.9 : 0.05} roughness={0.5} />
      </mesh>
      {/* Domed glass */}
      <mesh position={[0, 0, 0.0062]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.45, 1]}>
        <sphereGeometry args={[0.0086, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color="#ffffff" transparent opacity={0.22} roughness={0.05} metalness={0} clearcoat={1} clearcoatRoughness={0.05} />
      </mesh>
    </group>
  );
}

function Rivets() {
  const items = useMemo(() => {
    const out: Array<[number, number, number]> = [];
    const { w, h, d } = CRATE;
    for (const z of [d / 2 + 0.002, -d / 2 - 0.002]) {
      for (let i = 0; i <= 10; i++) {
        const x = -w / 2 + 0.03 + (i * (w - 0.06)) / 10;
        out.push([x, h / 2 - 0.022, z], [x, -h / 2 + 0.022, z]);
      }
    }
    return out;
  }, []);
  return (
    <>
      {items.map((p, i) => (
        // Domed rivet heads, each slightly different (hand-set).
        <mesh key={i} position={p} rotation={[p[2] > 0 ? Math.PI / 2 : -Math.PI / 2, 0, i * 1.7]} scale={[1, 0.55 + ((i * 37) % 10) * 0.02, 1]} castShadow>
          <sphereGeometry args={[0.0075, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <Worn kind="metal" color="#4a4d34" seed={`rivet${i}`} metalness={0.55} roughness={0.6} />
        </mesh>
      ))}
    </>
  );
}

/** Flat plane slightly in front of a surface, carrying a texture. */
function Decal({ texture, size, position, rotation, transparent = true }: {
  texture: THREE.Texture;
  size: [number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
  transparent?: boolean;
}) {
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={size} />
      <meshStandardMaterial map={texture} transparent={transparent} roughness={0.8} metalness={0.1} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

function TimerScreen({ timeText, strikes, maxStrikes }: { timeText: string; strikes: number; maxStrikes: number }) {
  const [, ctx, texture] = useMemo(() => makeTimerCanvas(), []);
  useEffect(() => {
    drawTimer(ctx, 512, 384, timeText, strikes, maxStrikes);
    texture.needsUpdate = true;
  }, [ctx, texture, timeText, strikes, maxStrikes]);
  return (
    <mesh position={[0, 0, 0.013]}>
      <planeGeometry args={[SLOT_SIZE * 0.86, SLOT_SIZE * 0.645]} />
      <meshStandardMaterial map={texture} emissiveMap={texture} emissive="#ffffff" emissiveIntensity={0.85} roughness={0.15} metalness={0} />
    </mesh>
  );
}

function SlotView({ slot, props }: { slot: Slot; props: CrateProps }) {
  const { pos, normal } = slotPlacement(slot.face, slot.position);
  const c = slot.content;
  const regular = c.kind === "module" && !c.needy;
  const solved = regular && props.solved.has(c.index);
  const def = regular ? getModule(c.moduleId) : undefined;
  const key = slotKey(slot);
  const active = props.selected === key;
  const label = useMemo(() => {
    if (c.kind === "empty") return makeStencilTexture(["OBTURATEUR"], { width: 512, height: 128, color: "rgba(200,195,180,0.55)" });
    if (c.kind === "module" && c.needy) return makePlateTexture(["PARASITE", "EN VEILLE"], { width: 512, height: 256, bg: "#2c2d2e", fg: "#c9c4b4" });
    return null;
  }, [c]);
  const status = useMemo(
    () =>
      regular
        ? makeStatusTexture(solved)
        : null,
    [regular, solved],
  );
  const rotY = normal[2] < 0 ? Math.PI : 0;
  const selectable = c.kind !== "empty";
  const s = SLOT_SIZE;
  const corner = s / 2 - 0.016;

  // Clicks bubble here from every part of the module: zoom in when not zoomed yet.
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!selectable || active || e.delta > 4) return; // ignore drags (rotating the crate)
    e.stopPropagation();
    props.onSelectSlot(slot);
  };

  return (
    <group
      position={pos}
      rotation={[0, rotY, 0]}
      onClick={handleClick}
      onPointerOver={(e) => {
        if (!selectable || active) return;
        e.stopPropagation();
        document.body.style.cursor = "zoom-in";
      }}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      <mesh position={[0, 0, 0.004]} castShadow receiveShadow>
        <boxGeometry args={[s, s, 0.012]} />
        {/* Painted steel plate: scuffs, fingerprints and scratches where hands work */}
        <Worn kind="metal" color={c.kind === "empty" ? darkSteel.color : steel.color} seed={`plate${key}`} metalness={0.7} roughness={0.5} repeat={[2, 2]} />
      </mesh>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sy) =>
          regular && sx === 1 && sy === 1 ? null : <Screw key={`${sx}${sy}`} position={[sx * corner, sy * corner, 0.012]} />,
        ),
      )}
      {c.kind === "timer" && <TimerScreen timeText={props.timeText} strikes={props.strikes} maxStrikes={props.maxStrikes} />}
      {label && (
        <Decal texture={label} size={c.kind === "empty" ? [s * 0.8, s * 0.2] : [s * 0.7, s * 0.35]} position={[0, -0.01, 0.0105]} transparent={c.kind === "empty"} />
      )}
      {/* Status lamp in the top-right corner: ○ to do, ✓ solved */}
      {regular && status && <StatusLamp texture={status} solved={solved} position={[corner - 0.002, corner - 0.002, 0.0098]} />}
      {def && c.kind === "module" && (
        <group position={[0, 0, 0.010]}>
          <def.BombView state={props.moduleStates[c.index]} onAction={(a: unknown) => props.onModuleAction(c.index, a)} active={active && !solved} />
        </group>
      )}
    </group>
  );
}

function Handle({ side }: { side: 1 | -1 }) {
  const x = side * (CRATE.w / 2 + 0.035);
  const mat = <Worn kind="metal" color="#2f302c" seed={`handle${side}`} metalness={0.75} roughness={0.5} repeat={[1, 3]} />;
  return (
    <group position={[x, 0.17, 0]}>
      {/* Grip bar along z */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <RCyl args={[0.011, 0.011, 0.22, 0.004, 24]} />
        {mat}
      </mesh>
      {/* Stand-offs along x, back to the crate wall */}
      {[-1, 1].map((k) => (
        <mesh key={k} position={[-side * 0.0175, 0, k * 0.1]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <RCyl args={[0.009, 0.0105, 0.035, 0.002, 20]} />
          {mat}
        </mesh>
      ))}
    </group>
  );
}

/** Power cells on the left side (x < 0). */
function Cells({ count }: { count: number }) {
  const spots: Array<[number, number]> = [
    [-0.12, 0.08],
    [-0.12, -0.08],
    [-0.21, 0.08],
    [-0.21, -0.08],
  ];
  const label = useMemo(() => makePlateTexture(["CELLULE", "1,5 V"], { width: 256, height: 128, bg: "#b9a978", fg: "#1c1a14" }), []);
  return (
    <group position={[-CRATE.w / 2, 0, 0]}>
      {spots.slice(0, count).map(([y, z], i) => (
        <group key={i} position={[-0.03, y, z]}>
          {/* Holder */}
          <mesh position={[0.012, 0, 0]} castShadow>
            <boxGeometry args={[0.02, 0.06, 0.15]} />
            <Worn kind="metal" color={darkSteel.color} seed={`holder${i}`} />
          </mesh>
          {/* Cell (cylinder along z) */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <RCyl args={[0.022, 0.022, 0.12, 0.004, 32]} />
            <Worn kind="metal" color="#6b6248" seed={`cell${i}`} metalness={0.5} roughness={0.5} repeat={[1, 2]} />
          </mesh>
          <Decal texture={label} size={[0.08, 0.035]} position={[-0.0225, 0, 0]} rotation={[0, -Math.PI / 2, 0]} transparent={false} />
        </group>
      ))}
    </group>
  );
}

/** Lead seals and the factory plate on the right side (x > 0). */
function RightSide({ bomb }: { bomb: Bomb }) {
  const plate = useMemo(
    () => makePlateTexture(["PLAQUE DE FABRICATION", `USINE ${bomb.info.plate.factory}`, `ANNÉE ${bomb.info.plate.year}`], { width: 512, height: 256 }),
    [bomb],
  );
  const sealTextures = useMemo(
    () => bomb.info.seals.map((s) => makePlateTexture([String(s.number)], { width: 128, height: 128, bg: "#77787a", fg: "#1a1a1a" })),
    [bomb],
  );
  const zs = [0.13, 0, -0.13];
  return (
    <group position={[CRATE.w / 2, 0, 0]}>
      <Decal texture={plate} size={[0.24, 0.12]} position={[0.003, -0.02, 0]} rotation={[0, Math.PI / 2, 0]} transparent={false} />
      {bomb.info.seals.map((seal, i) => {
        const tex = sealTextures[i];
        const z = zs[i] ?? 0;
        return (
          <group key={seal.number} position={[0.015, -0.19, z]}>
            {/* Wire through two eyelets: intact = continuous, broken = cut with a gap and a dangling seal. */}
            {seal.broken ? (
              <>
                <mesh position={[0, 0.05, -0.025]} rotation={[0.5, 0, 0]}>
                  <cylinderGeometry args={[0.0018, 0.0018, 0.045, 8]} />
                  <Worn kind="brushed" color="#b0b0b0" seed="wire" repeat={[1, 4]} />
                </mesh>
                <mesh position={[0, 0.05, 0.03]} rotation={[-0.3, 0, 0]}>
                  <cylinderGeometry args={[0.0018, 0.0018, 0.03, 8]} />
                  <Worn kind="brushed" color="#b0b0b0" seed="wire" repeat={[1, 4]} />
                </mesh>
              </>
            ) : (
              <mesh position={[0, 0.045, 0]}>
                <torusGeometry args={[0.035, 0.0018, 8, 24, Math.PI]} />
                <Worn kind="brushed" color="#b0b0b0" seed="wire" repeat={[1, 4]} />
              </mesh>
            )}
            <group position={seal.broken ? [0.0, -0.025, 0.01] : [0, 0, 0]} rotation={seal.broken ? [0.6, 0, 0.3] : [0, 0, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                {/* Lead seal: soft metal, crushed by the pliers, so a fat fillet and a dull finish */}
                <RCyl args={[0.021, 0.0225, 0.012, 0.0045, 32]} />
                <Worn kind="metal" color="#7b7c7e" seed={`seal${i}`} metalness={0.45} roughness={0.7} />
              </mesh>
              {tex && <Decal texture={tex} size={[0.026, 0.026]} position={[0.0065, 0, 0]} rotation={[0, Math.PI / 2, 0]} transparent={false} />}
            </group>
          </group>
        );
      })}
    </group>
  );
}

function TopMarkings({ bomb }: { bomb: Bomb }) {
  const matricule = useMemo(() => makeStencilTexture([`MATR. ${bomb.info.matricule}`]), [bomb]);
  const warning = useMemo(() => makeStencilTexture(["SECTION D · NE PAS OUVRIR"], { color: "rgba(225,220,200,0.6)" }), []);
  const y = CRATE.h / 2 + 0.001;
  return (
    <>
      <Decal texture={matricule} size={[0.62, 0.155]} position={[0, y, 0.04]} rotation={[-Math.PI / 2, 0, 0]} />
      <Decal texture={warning} size={[0.5, 0.125]} position={[0, y, -0.14]} rotation={[-Math.PI / 2, 0, 0]} />
    </>
  );
}

export function Crate(props: CrateProps) {
  const paint = useMemo(() => makePaintTextures(), []);
  const { bomb } = props;
  const root = useRef<THREE.Group>(null);
  // After every render (cords re-plugged, levers moved…), new meshes also cast and receive shadows.
  useLayoutEffect(() => {
    if (root.current) enableShadows(root.current);
  });
  return (
    <group ref={root}>
      <RoundedBox args={[CRATE.w, CRATE.h, CRATE.d]} radius={0.018} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial map={paint.map} roughnessMap={paint.roughnessMap} metalness={0.55} roughness={1} />
      </RoundedBox>
      <Rivets />
      <TopMarkings bomb={bomb} />
      <Cells count={bomb.info.cells} />
      <RightSide bomb={bomb} />
      <Handle side={1} />
      <Handle side={-1} />
      {bomb.slots.map((slot) => (
        <SlotView key={slotKey(slot)} slot={slot} props={props} />
      ))}
    </group>
  );
}
