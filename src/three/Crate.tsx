import { memo, useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { Bomb, Slot } from "../core/types";
import { getModule } from "../modules/registry";
import { Rng } from "../core/rng";
import { enableShadows, RCyl, Screw, Worn } from "./wear";
import { CRATE, SLOT_SIZE, slotPlacement } from "./layout";
import { erode, makeCanvasTexture, makePaintTextures, makePlateTexture, makeStencilTexture, MONO_FONT, stampText } from "./textures";
import { Timer } from "./Timer";

export const slotKey = (s: Slot) => `${s.face}:${s.position}`;

interface CrateProps {
  /** Game over: modules no longer react to clicks. */
  locked?: boolean;
  bomb: Bomb;
  timeText: string;
  strikes: number;
  maxStrikes: number;
  solved: ReadonlySet<number>;
  selected: string | null;
  onSelectSlot(slot: Slot): void;
  moduleStates: readonly unknown[];
  onModuleAction(index: number, action: unknown): void;
  needyStates: readonly unknown[];
  onNeedyAction(index: number, action: unknown): void;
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
      // Thin ring well inside the lens: reads as "not yet", not as a zero.
      ctx.lineWidth = 6;
      ctx.arc(64, 64, 24, 0, Math.PI * 2);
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

/**
 * One module's 3D view. Memoised: the game state changes every frame (the timer), but a module only
 * needs to redraw when its own state or its active flag changes. Without this, every click waited for
 * the whole crate to re-render, which delayed the lever animations.
 */
const ModuleHost = memo(function ModuleHost({
  moduleId,
  index,
  state,
  onModuleAction,
  active,
}: {
  moduleId: string;
  index: number;
  state: unknown;
  onModuleAction(index: number, action: unknown): void;
  active: boolean;
}) {
  const def = getModule(moduleId);
  const onAction = useCallback((a: unknown) => onModuleAction(index, a), [onModuleAction, index]);
  if (!def) return null;
  return <def.BombView state={state} onAction={onAction} active={active} />;
});

function SlotView({ slot, props }: { slot: Slot; props: CrateProps }) {
  const { pos, normal } = slotPlacement(slot.face, slot.position);
  const c = slot.content;
  const regular = c.kind === "module" && !c.needy;
  const solved = regular && props.solved.has(c.index);
  const def = c.kind === "module" ? getModule(c.moduleId) : undefined;
  const key = slotKey(slot);
  const active = props.selected === key;
  const label = useMemo(() => {
    if (c.kind === "empty") return makeStencilTexture(["OBTURATEUR"], { width: 512, height: 128, color: "rgba(200,195,180,0.55)" });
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
  // Only the slot actually under the pointer counts: a click on the crate's shell or on a module of
  // the near face must never reach a module on the far side through the crate.
  const root = useRef<THREE.Group>(null);
  const firstHitIsMine = (e: ThreeEvent<MouseEvent | PointerEvent>) => {
    for (let o: THREE.Object3D | null = e.intersections[0]?.object ?? null; o; o = o.parent) if (o === root.current) return true;
    return false;
  };
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!firstHitIsMine(e)) return;
    // Zoomed in: the module's own parts handle their clicks. A click that reached the slot through
    // a part without a handler (e.g. the patch board's invisible pointer catcher, in front of the
    // jacks) must go on to the next part under the pointer, so it is not stopped here.
    if (active) return;
    e.stopPropagation();
    if (!selectable || e.delta > 4) return; // ignore drags (rotating the crate)
    props.onSelectSlot(slot);
  };

  return (
    <group
      ref={root}
      position={pos}
      rotation={[0, rotY, 0]}
      onClick={handleClick}
      onPointerOver={(e) => {
        if (!selectable || active || !firstHitIsMine(e)) return;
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
      {c.kind === "timer" && <Timer timeText={props.timeText} strikes={props.strikes} maxStrikes={props.maxStrikes} />}
      {label && (
        <Decal texture={label} size={c.kind === "empty" ? [s * 0.8, s * 0.2] : [s * 0.7, s * 0.35]} position={[0, -0.01, 0.0105]} transparent={c.kind === "empty"} />
      )}
      {/* Status lamp in the top-right corner: ○ to do, ✓ solved */}
      {regular && status && <StatusLamp texture={status} solved={solved} position={[corner - 0.002, corner - 0.002, 0.0098]} />}
      {def && c.kind === "module" && (
        <group position={[0, 0, 0.010]}>
          {c.needy ? (
            <ModuleHost moduleId={c.moduleId} index={c.index} state={props.needyStates[c.index]} onModuleAction={props.onNeedyAction} active={active && !props.locked} />
          ) : (
            <ModuleHost moduleId={c.moduleId} index={c.index} state={props.moduleStates[c.index]} onModuleAction={props.onModuleAction} active={active && !solved && !props.locked} />
          )}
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
  const label = useMemo(cellLabelTexture, []);
  const R = 0.022;
  return (
    <group position={[-CRATE.w / 2, 0, 0]}>
      {spots.slice(0, count).map(([y, z], i) => (
        <group key={i} position={[-0.03, y, z]}>
          {/* Base strip screwed to the wall */}
          <RoundedBox args={[0.006, 0.034, 0.15]} radius={0.0015} smoothness={2} position={[0.027, 0, 0]}>
            <Worn kind="metal" color={darkSteel.color} seed={`holder${i}`} />
          </RoundedBox>
          {/* Two spring clips hugging the cell */}
          {[-0.042, 0.042].map((cz) => (
            <mesh key={cz} position={[0.004, 0, cz]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[R + 0.0016, 0.0016, 10, 40, Math.PI * 1.25]} />
              <Worn kind="brushed" color="#9b978c" seed={`clip${i}${cz}`} />
            </mesh>
          ))}
          {/* Cell (cylinder along z) with a printed paper sleeve wrapped on it */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <RCyl args={[R, R, 0.12, 0.004, 32]} />
            <Worn kind="metal" color="#6b6248" seed={`cell${i}`} metalness={0.5} roughness={0.5} repeat={[1, 2]} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[R + 0.0004, R + 0.0004, 0.08, 48, 1, true, (3 * Math.PI) / 2 - 0.8, 1.6]} />
            <meshStandardMaterial map={label} roughness={0.85} />
          </mesh>
          {/* Brass terminals at both ends */}
          {[-1, 1].map((k) => (
            <mesh key={k} position={[0, 0, k * 0.0615]} rotation={[Math.PI / 2, 0, 0]}>
              <RCyl args={[0.006, 0.006, 0.004, 0.0012, 20]} />
              <Worn kind="brushed" color="#b99a55" seed={`term${i}${k}`} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Paper sleeve of a cell. Canvas x runs around the cell, y along its axis: the text is drawn turned. */
function cellLabelTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 512, (ctx) => {
    ctx.fillStyle = "#b9a978";
    ctx.fillRect(0, 0, 256, 512);
    const rng = new Rng("cell-label");
    for (let i = 0; i < 6; i++) {
      const x = rng.next() * 256;
      const y = rng.next() * 512;
      const r = 10 + rng.next() * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(90,70,30,${0.04 + rng.next() * 0.05})`);
      g.addColorStop(1, "rgba(90,70,30,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.save();
    ctx.translate(128, 256);
    ctx.rotate(-Math.PI / 2);
    ctx.strokeStyle = "rgba(28,26,20,0.85)";
    ctx.lineWidth = 5;
    ctx.strokeRect(-230, -100, 460, 200);
    ctx.fillStyle = "#1c1a14";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold 64px ${MONO_FONT}`;
    ctx.fillText("CELLULE", 0, -34);
    ctx.fillText("1,5 V", 0, 44);
    ctx.restore();
    erode(ctx, 256, 512, rng, 0.08);
  });
}

/**
 * Security seal: a wire threaded through two eyelets screwed into the side, its ends crimped into a lead
 * disc stamped with a number. Broken: the wire is cut, one end hangs from its eyelet, the seal dangles.
 */
function Seal({ number, broken, position }: { number: number; broken: boolean; position: [number, number, number] }) {
  const face = useMemo(
    () =>
      makeCanvasTexture(128, 128, (ctx) => {
        ctx.fillStyle = "#7b7c7e";
        ctx.fillRect(0, 0, 128, 128);
        const rng = new Rng(`lead${number}`);
        for (let i = 0; i < 600; i++) {
          ctx.fillStyle = `rgba(${rng.next() > 0.5 ? "255,255,255" : "0,0,0"},${rng.next() * 0.12})`;
          ctx.fillRect(rng.next() * 128, rng.next() * 128, 2, 2);
        }
        // Jaw marks of the sealing pliers.
        ctx.strokeStyle = "rgba(0,0,0,0.25)";
        ctx.lineWidth = 2;
        for (let y = 18; y < 128; y += 14) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(128, y);
          ctx.stroke();
        }
        stampText(ctx, String(number), 64, 68, 64);
      }),
    [number],
  );
  const wire = useMemo(() => {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const tube = (pts: THREE.Vector3[], closed = false) =>
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, "centripetal"), 64, 0.0009, 6, closed);
    if (!broken) {
      // One loop: through the left eyelet, over to the right one, down into the seal and back.
      return [tube([V(0.03, 0.03, 0.009), V(0, 0.034, 0.008), V(-0.03, 0.03, 0.009), V(-0.016, 0.004, 0.012), V(-0.003, -0.012, 0.013), V(0.003, -0.012, 0.013), V(0.016, 0.004, 0.012)], true)];
    }
    return [
      // Cut end hanging from the left eyelet.
      tube([V(-0.03, 0.03, 0.009), V(-0.034, 0.016, 0.011), V(-0.031, 0.002, 0.01), V(-0.026, -0.006, 0.008)]),
      // The rest still through the right eyelet, the seal hanging at its end.
      tube([V(0.03, 0.03, 0.009), V(0.033, 0.012, 0.012), V(0.028, -0.01, 0.012), V(0.021, -0.026, 0.012)]),
    ];
  }, [broken]);
  const sealPos: [number, number, number] = broken ? [0.019, -0.038, 0.012] : [0, -0.022, 0.012];
  return (
    <group position={position}>
      {[-0.03, 0.03].map((x) => (
        <group key={x} position={[x, 0.03, 0]}>
          {/* Screw-in eyelet: shank boss and ring standing out of the wall */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.002]}>
            <RCyl args={[0.0028, 0.0034, 0.004, 0.001, 16]} />
            <Worn kind="metal" color="#8a8780" seed={`eyeboss${x}${number}`} />
          </mesh>
          <mesh position={[0, 0, 0.009]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.0042, 0.0012, 10, 24]} />
            <Worn kind="brushed" color="#a8a59c" seed={`eye${x}${number}`} />
          </mesh>
        </group>
      ))}
      {wire.map((g, k) => (
        <mesh key={k} geometry={g}>
          <Worn kind="brushed" color="#b4b1a8" seed={`wire${number}${k}`} repeat={[6, 1]} />
        </mesh>
      ))}
      <group position={sealPos} rotation={broken ? [0, 0, 0.5] : [0, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          {/* Lead: soft metal crushed by the pliers, so a fat fillet and a dull finish */}
          <RCyl args={[0.011, 0.012, 0.007, 0.0028, 32]} />
          <Worn kind="metal" color="#7b7c7e" seed={`seal${number}`} metalness={0.45} roughness={0.7} />
        </mesh>
        <mesh position={[0, 0, 0.0036]}>
          <circleGeometry args={[0.0088, 32]} />
          <meshStandardMaterial map={face} metalness={0.45} roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

/** Lead seals and the factory plate on the right side (x > 0). */
function RightSide({ bomb }: { bomb: Bomb }) {
  const plate = useMemo(
    () => makePlateTexture(["PLAQUE DE FABRICATION", `USINE ${bomb.info.plate.factory}`, `ANNÉE ${bomb.info.plate.year}`], { width: 512, height: 256 }),
    [bomb],
  );
  const zs = [0.13, 0, -0.13];
  return (
    <group position={[CRATE.w / 2, 0, 0]}>
      <Decal texture={plate} size={[0.24, 0.12]} position={[0.003, -0.02, 0]} rotation={[0, Math.PI / 2, 0]} transparent={false} />
      {/* The side faces +x: this frame turns it so +z points out of the side, like a module face */}
      <group rotation={[0, Math.PI / 2, 0]}>
        {bomb.info.seals.map((seal, i) => (
          <Seal key={seal.number} number={seal.number} broken={seal.broken} position={[-(zs[i] ?? 0), -0.165, 0]} />
        ))}
      </group>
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
      {/* The shell takes part in picking (handler that does nothing), so it hides the slots behind it. */}
      <RoundedBox args={[CRATE.w, CRATE.h, CRATE.d]} radius={0.018} smoothness={4} castShadow receiveShadow onClick={(e) => e.stopPropagation()}>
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
