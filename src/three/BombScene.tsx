import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CameraControls } from "@react-three/drei";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Bomb, Slot } from "../core/types";
import { Crate, slotKey } from "./Crate";
import { Explosion } from "./Explosion";
import { CRATE, slotPlacement } from "./layout";

const HOME_POSITION: [number, number, number] = [0.75, 0.6, 1.45];
const HOME_TARGET: [number, number, number] = [0, 0, 0];
const ZOOM_DISTANCE = 0.5;
/** Closest the camera may get to the crate centre in overview: outside the crate whatever the angle. */
const OVERVIEW_MIN_DISTANCE = 0.85;
/** Closest to a module's face when zoomed in, and how far around it the view may swing (radians). */
const ZOOM_MIN_DISTANCE = 0.16;
const ZOOM_MAX_SWING = 0.85;

export interface BombSceneProps {
  bomb: Bomb;
  /** The bomb went off: play the blast. */
  exploded?: boolean;
  /** Game over: no module reacts any more. */
  locked?: boolean;
  /** Called once every material is compiled and the first frame is drawn. */
  onReady?(): void;
  timeText: string;
  strikes: number;
  maxStrikes: number;
  solved: ReadonlySet<number>;
  selected: string | null;
  onSelect(key: string | null): void;
  moduleStates: readonly unknown[];
  onModuleAction(index: number, action: unknown): void;
  needyStates: readonly unknown[];
  onNeedyAction(index: number, action: unknown): void;
}

/** Procedural studio environment for PBR reflections (no HDRI download). */
function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.35;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Bench() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -CRATE.h / 2, 0]} receiveShadow>
      <planeGeometry args={[6, 6]} />
      <meshStandardMaterial color="#2e241b" roughness={0.88} metalness={0.05} />
    </mesh>
  );
}

function CameraRig({ bomb, selected, viewToken, onLeave }: { bomb: Bomb; selected: string | null; viewToken: number; onLeave(): void }) {
  const controls = useRef<ComponentRef<typeof CameraControls>>(null);
  // Backing away from a module with the wheel leaves it, as Échap does: otherwise the module stays
  // selected from afar and a click on it neither zooms back in nor reaches its parts reliably.
  // Only once the camera has arrived near the module, so the zoom-in travel itself never counts.
  const arrived = useRef(false);
  useEffect(() => {
    arrived.current = false;
  }, [selected, viewToken]);
  useFrame(() => {
    const c = controls.current;
    if (!c || !selected) return;
    const far = c.distance > ZOOM_DISTANCE * 1.6;
    if (!far) arrived.current = true;
    else if (arrived.current) {
      arrived.current = false;
      onLeave();
    }
  });
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const slot = selected ? bomb.slots.find((s) => slotKey(s) === selected) : undefined;
    if (!slot) {
      // Overview: orbit freely, but never closer than the crate's own size (no flying inside it).
      c.minDistance = OVERVIEW_MIN_DISTANCE;
      c.minAzimuthAngle = -Infinity;
      c.maxAzimuthAngle = Infinity;
      // Overview of the face being looked at: front, or the same three-quarter view of the back.
      c.normalizeRotations();
      const [hx, hy, hz] = HOME_POSITION;
      const radius = Math.hypot(hx, hy, hz);
      const back = Math.cos(c.azimuthAngle) < 0;
      const az = Math.atan2(hx, hz) + (back ? Math.PI : 0);
      void c.setTarget(...HOME_TARGET, true);
      void c.rotateTo(az + 2 * Math.PI * Math.round((c.azimuthAngle - az) / (2 * Math.PI)), Math.acos(hy / radius), true);
      void c.dollyTo(radius, true);
      return;
    }
    const { pos, normal } = slotPlacement(slot.face, slot.position);
    // Close-up: get near the module, but only from in front of its face.
    c.normalizeRotations();
    // Turn round the crate the short way: pick, among the equivalent angles, the one nearest the camera's.
    const nearest = (a: number) => a + 2 * Math.PI * Math.round((c.azimuthAngle - a) / (2 * Math.PI));
    const facing = nearest(normal[2] < 0 ? Math.PI : 0);
    c.minDistance = ZOOM_MIN_DISTANCE;
    c.minAzimuthAngle = facing - ZOOM_MAX_SWING;
    c.maxAzimuthAngle = facing + ZOOM_MAX_SWING;
    // Slightly from above and to the right: reliefs (wells, slots, levers) read better than dead-on.
    const side = 0.07;
    const off = [normal[0] * ZOOM_DISTANCE + normal[2] * side, normal[1] * ZOOM_DISTANCE + 0.09, normal[2] * ZOOM_DISTANCE - normal[0] * side];
    const radius = Math.hypot(off[0]!, off[1]!, off[2]!);
    void c.setTarget(pos[0], pos[1], pos[2], true);
    void c.rotateTo(nearest(Math.atan2(off[0]!, off[2]!)), Math.acos(off[1]! / radius), true);
    void c.dollyTo(radius, true);
    // viewToken: re-run even when `selected` is unchanged (e.g. Échap while already in overview).
  }, [bomb, selected, viewToken]);
  return (
    <CameraControls
      ref={controls}
      makeDefault
      minDistance={OVERVIEW_MIN_DISTANCE}
      maxDistance={2.6}
      minPolarAngle={0.2}
      maxPolarAngle={Math.PI * 0.56}
      truckSpeed={0}
      smoothTime={0.35}
    />
  );
}

/**
 * Compiles every shader in the background (parallel compile where the GPU allows it), then lets two
 * frames go by so textures and shadows are uploaded too, and only then says the bomb is ready.
 */
function Warmup({ onReady }: { onReady(): void }) {
  const { gl, scene, camera } = useThree();
  const done = useRef(false);
  useEffect(() => {
    let cancelled = false;
    const finish = () => {
      if (cancelled || done.current) return;
      done.current = true;
      onReady();
    };
    gl.compileAsync(scene, camera)
      .catch(() => undefined)
      .then(() => requestAnimationFrame(() => requestAnimationFrame(finish)));
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera, onReady]);
  return null;
}

export function BombScene(props: BombSceneProps) {
  const down = useRef<{ x: number; y: number } | null>(null);
  const [viewToken, setViewToken] = useState(0);
  const { onSelect: notify } = props;
  const onSelect = useCallback(
    (key: string | null) => {
      notify(key);
      setViewToken((n) => n + 1);
    },
    [notify],
  );

  const leave = useCallback(() => onSelect(null), [onSelect]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSelect(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSelect]);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: HOME_POSITION, fov: 40, near: 0.05, far: 30 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
      onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
      onPointerMissed={(e) => {
        // A click in the void (not a drag) zooms back out.
        const d = down.current;
        if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) onSelect(null);
      }}
    >
      <color attach="background" args={["#0f1112"]} />
      <fog attach="fog" args={["#0f1112", 3, 9]} />
      <Environment />
      <ambientLight intensity={0.12} />
      {/* Work lamp above the bench */}
      <spotLight
        position={[1.2, 2.4, 1.6]}
        angle={0.55}
        penumbra={0.6}
        intensity={28}
        color="#ffdcae"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0001}
        shadow-normalBias={0.0015}
        shadow-camera-near={1}
        shadow-camera-far={5}
      />
      {/* Cold fill from behind */}
      <directionalLight position={[-2, 1.2, -2]} intensity={0.6} color="#9fb4c8" />
      <Crate
        bomb={props.bomb}
        timeText={props.timeText}
        strikes={props.strikes}
        maxStrikes={props.maxStrikes}
        solved={props.solved}
        selected={props.selected}
        onSelectSlot={(s: Slot) => onSelect(slotKey(s))}
        moduleStates={props.moduleStates}
        onModuleAction={props.onModuleAction}
        needyStates={props.needyStates}
        onNeedyAction={props.onNeedyAction}
        locked={props.locked}
      />
      <Bench />
      <Explosion active={!!props.exploded} />
      {props.onReady && <Warmup onReady={props.onReady} />}
      <CameraRig bomb={props.bomb} selected={props.selected} viewToken={viewToken} onLeave={leave} />
    </Canvas>
  );
}
