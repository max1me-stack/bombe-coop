import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { fitText, makeCanvasTexture, MONO_FONT } from "../../three/textures";
import { hoverProps, onPart, type BombViewProps } from "../view";
import { CORD_COUNT, type PatchAction, type PatchState, type Station } from "./logic";

const JACK_X = [-0.1, -0.05, 0, 0.05, 0.1];
const ROW_Y = { o: 0.06, d: -0.005 } as const;
const PARK_Y = -0.095;
const PARK_X = [-0.09, -0.045, 0];
/** Sheath colours: decorative only, never used by the rules. */
const CORD_COLORS = ["#1c1c1c", "#d8b21e", "#2c5ea8"];

function plateTexture(name: Station, barred: boolean) {
  return makeCanvasTexture(256, 80, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 80);
    g.addColorStop(0, "#c9a85a");
    g.addColorStop(1, "#8d7234");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 80);
    ctx.fillStyle = "#2a2111";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, name, 236, 44, MONO_FONT);
    ctx.fillText(name, 128, 42);
    if (barred) {
      // Grease-pencil cross.
      ctx.strokeStyle = "rgba(20,20,20,0.85)";
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(14, 10);
      ctx.lineTo(242, 70);
      ctx.moveTo(242, 10);
      ctx.lineTo(14, 70);
      ctx.stroke();
    }
  });
}

function textTexture(text: string, w = 512, h = 64, color = "#d8d2bf") {
  return makeCanvasTexture(w, h, (ctx) => {
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, text, w - 10, h * 0.7, MONO_FONT);
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

function ringTexture(n: number) {
  return makeCanvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = "#b9b4a6";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#111";
    ctx.font = `bold 96px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(n), 64, 70);
  });
}

type V3 = [number, number, number];

function Cable({ from, to, color, hang }: { from: V3; to: V3; color: string; hang: number }) {
  const geo = useMemo(() => {
    // Arc outwards (towards the player) and sag a little: the cable stays between the two rows.
    const mid = new THREE.Vector3((from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - hang, Math.max(from[2], to[2]) + 0.04);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(...from), mid, new THREE.Vector3(...to)]);
    return new THREE.TubeGeometry(curve, 32, 0.0032, 8, false);
  }, [from, to, hang]);
  return (
    <mesh geometry={geo} castShadow>
      <meshStandardMaterial color={color} roughness={0.75} />
    </mesh>
  );
}

function Plug({ position, n, color, raised, onClick, active }: {
  position: V3;
  n: number;
  color: string;
  raised?: boolean;
  onClick: ReturnType<typeof onPart>;
  active: boolean;
}) {
  const ring = useMemo(() => ringTexture(n + 1), [n]);
  return (
    <group position={[position[0], position[1], position[2] + (raised ? 0.02 : 0)]} onClick={onClick} {...hoverProps(active)}>
      <mesh position={[0, 0, 0.012]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.0075, 0.0075, 0.022, 16]} />
        <meshStandardMaterial color={color} roughness={0.6} emissive={raised ? "#ffcc66" : "#000"} emissiveIntensity={raised ? 0.35 : 0} />
      </mesh>
      {/* Numbered ring, readable from the front */}
      <mesh position={[0, 0, 0.0235]}>
        <circleGeometry args={[0.0075, 24]} />
        <meshStandardMaterial map={ring} />
      </mesh>
    </group>
  );
}

export function PatchBombView({ state, onAction, active }: BombViewProps<PatchState, PatchAction>) {
  const plates = useMemo(
    () => ({
      o: state.origins.map((s) => plateTexture(s, state.barred.includes(s))),
      d: state.dests.map((s) => plateTexture(s, state.barred.includes(s))),
    }),
    [state.origins, state.dests, state.barred],
  );
  const titles = useMemo(() => ({ o: textTexture("ORIGINE"), d: textTexture("DESTINATION"), est: textTexture("ÉTABLIR", 256, 64) }), []);
  const lever = useRef<THREE.Group>(null);
  const leverDown = useRef(0);
  useFrame((_, dt) => {
    leverDown.current = Math.max(0, leverDown.current - dt);
    if (lever.current) lever.current.rotation.x = leverDown.current > 0 ? 0.9 : 0;
  });

  const jackPos = (row: "o" | "d", i: number): V3 => [JACK_X[i] ?? 0, ROW_Y[row], 0.006];
  const parkPos = (n: number): V3 => [PARK_X[n] ?? 0, PARK_Y, 0.004];

  return (
    <group>
      {(["o", "d"] as const).map((row) => (
        <group key={row}>
          <mesh position={[0, row === "o" ? ROW_Y.o + 0.042 : ROW_Y.d - 0.042, 0.001]}>
            <planeGeometry args={[0.16, 0.02]} />
            <meshStandardMaterial map={titles[row]} transparent />
          </mesh>
          {JACK_X.map((x, i) => (
            <group key={i}>
              {/* Jack socket */}
              <group position={[x, ROW_Y[row], 0]} onClick={onPart(active, () => onAction({ type: "jack", row, index: i }))} {...hoverProps(active)}>
                <mesh position={[0, 0, 0.004]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.011, 0.011, 0.008, 20]} />
                  <meshStandardMaterial color="#b8b4aa" metalness={0.9} roughness={0.3} />
                </mesh>
                <mesh position={[0, 0, 0.0082]}>
                  <circleGeometry args={[0.0055, 16]} />
                  <meshStandardMaterial color="#050505" />
                </mesh>
              </group>
              {/* Brass name plate: outside the rows, so cords never hide it */}
              <mesh position={[x, row === "o" ? ROW_Y.o + 0.02 : ROW_Y.d - 0.02, 0.0015]}>
                <planeGeometry args={[0.046, 0.0145]} />
                <meshStandardMaterial map={plates[row][i]} metalness={0.6} roughness={0.35} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Cords */}
      {Array.from({ length: CORD_COUNT }, (_, n) => {
        const c = state.cords[n];
        if (!c) return null;
        const color = CORD_COLORS[n] ?? "#333";
        const held = state.held === n;
        const ends: V3[] = [];
        if (c.o !== null) ends.push(jackPos("o", c.o));
        if (c.d !== null) ends.push(jackPos("d", c.d));
        const take = onPart(active, () => onAction({ type: "take", cord: n }));
        const unplugAt = (row: "o" | "d", idx: number) => onPart(active, () => onAction({ type: "jack", row, index: idx }));
        return (
          <group key={n}>
            {ends.length === 0 && <Plug position={parkPos(n)} n={n} color={color} raised={held} onClick={take} active={active} />}
            {c.o !== null && <Plug position={jackPos("o", c.o)} n={n} color={color} onClick={unplugAt("o", c.o)} active={active} />}
            {c.d !== null && <Plug position={jackPos("d", c.d)} n={n} color={color} onClick={unplugAt("d", c.d)} active={active} />}
            {ends.length === 2 && <Cable from={ends[0]!} to={ends[1]!} color={color} hang={0.03} />}
            {ends.length === 1 && (
              <>
                <Cable from={ends[0]!} to={parkPos(n)} color={color} hang={0.02} />
                <Plug position={parkPos(n)} n={n} color={color} raised={held} onClick={take} active={active} />
              </>
            )}
            {ends.length === 0 && <Cable from={parkPos(n)} to={[parkPos(n)[0] + 0.01, PARK_Y - 0.03, 0.004]} color={color} hang={0.01} />}
          </group>
        );
      })}

      {/* ÉTABLIR lever */}
      <group position={[0.085, -0.088, 0]}>
        <mesh position={[0, 0, 0.004]}>
          <boxGeometry args={[0.05, 0.03, 0.008]} />
          <meshStandardMaterial color="#202224" metalness={0.7} roughness={0.45} />
        </mesh>
        <group
          ref={lever}
          position={[0, 0.0, 0.008]}
          onClick={onPart(active, () => {
            leverDown.current = 0.5;
            onAction({ type: "establish" });
          })}
          {...hoverProps(active)}
        >
          <mesh position={[0, 0.0, 0.014]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.004, 0.004, 0.028, 12]} />
            <meshStandardMaterial color="#c4c0b6" metalness={0.9} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0, 0.03]}>
            <sphereGeometry args={[0.008, 16, 12]} />
            <meshStandardMaterial color="#141414" roughness={0.3} />
          </mesh>
        </group>
        <mesh position={[0, -0.023, 0.001]}>
          <planeGeometry args={[0.06, 0.014]} />
          <meshStandardMaterial map={titles.est} transparent />
        </mesh>
      </group>
    </group>
  );
}
