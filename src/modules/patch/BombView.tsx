import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { fitText, makeCanvasTexture, MONO_FONT } from "../../three/textures";
import { Rng } from "../../core/rng";
import { RCyl, Worn } from "../../three/wear";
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

/** Where the cord leaves a plug: right-angle exit, downwards, just behind the numbered cap. */
type Exit = 1 | -1;
const exitOf = (p: V3, dir: Exit): V3 => [p[0], p[1] + dir * 0.008, p[2] + 0.015];

/**
 * Rubber cord: sags under its own weight, bulges towards the player, wanders a little sideways
 * and keeps a few kinks from being coiled in storage. Shape is seeded so it does not flicker.
 */
function Cable({ from, to, color, hang, seed, exitFrom = -1, exitTo = -1 }: { from: V3; to: V3; color: string; hang: number; seed: string; exitFrom?: Exit; exitTo?: Exit }) {
  const geo = useMemo(() => {
    const rng = new Rng(`cable:${seed}:${from.join()}:${to.join()}`);
    const a = new THREE.Vector3(...exitOf(from, exitFrom));
    const b = new THREE.Vector3(...exitOf(to, exitTo));
    const pts: THREE.Vector3[] = [a, a.clone().add(new THREE.Vector3(0, exitFrom * 0.012, 0.004))];
    const a1 = pts[1]!;
    const b1 = b.clone().add(new THREE.Vector3(0, exitTo * 0.012, 0.004));
    const n = 5;
    const span = Math.min(1, a1.distanceTo(b1) / 0.12);
    const side = new THREE.Vector3().subVectors(b1, a1).cross(new THREE.Vector3(0, 0, 1)).normalize();
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const p = new THREE.Vector3().lerpVectors(a1, b1, t);
      const bell = Math.sin(Math.PI * t);
      p.y -= hang * bell;
      p.z += 0.03 * bell;
      const w = (rng.next() - 0.5) * 0.007 * bell * span;
      if (side.lengthSq() > 0) p.addScaledVector(side, w);
      p.z += (rng.next() - 0.5) * 0.006 * bell * span;
      pts.push(p);
    }
    pts.push(b1, b);
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    const segments = 140;
    const radial = 10;
    const radius = 0.0028;
    const g = new THREE.TubeGeometry(curve, segments, radius, radial, false);
    // Kinks and slight flattening: scale each ring of vertices around its centre.
    const kinks = Array.from({ length: 3 }, () => ({ at: 0.15 + rng.next() * 0.7, w: 0.015 + rng.next() * 0.02, k: 0.18 + rng.next() * 0.12 }));
    const pos = g.attributes.position as THREE.BufferAttribute;
    const centre = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      curve.getPointAt(u, centre);
      let s = 1 + Math.sin(u * 41) * 0.025;
      for (const kk of kinks) s -= kk.k * Math.exp(-(((u - kk.at) / kk.w) ** 2));
      for (let j = 0; j <= radial; j++) {
        const idx = i * (radial + 1) + j;
        v.fromBufferAttribute(pos, idx).sub(centre).multiplyScalar(s).add(centre);
        pos.setXYZ(idx, v.x, v.y, v.z);
      }
    }
    g.computeVertexNormals();
    return g;
  }, [from, to, hang, seed, exitFrom, exitTo]);
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]) + hang * 2;
  return (
    <mesh geometry={geo} castShadow>
      <Worn kind="rubber" color={color} seed={seed} repeat={[1, Math.max(2, Math.round(len * 60))]} />
    </mesh>
  );
}

function Plug({ position, n, color, raised, onClick, active, exit = -1 }: {
  exit?: Exit;
  position: V3;
  n: number;
  color: string;
  raised?: boolean;
  onClick: ReturnType<typeof onPart>;
  active: boolean;
}) {
  const ring = useMemo(() => ringTexture(n + 1), [n]);
  const glow = raised ? { emissive: "#ffcc66", emissiveIntensity: 0.35 } : {};
  return (
    <group position={[position[0], position[1], position[2] + (raised ? 0.02 : 0)]} onClick={onClick} {...hoverProps(active)}>
      {/* Nickel sleeve going into the jack */}
      <mesh position={[0, 0, 0.003]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <RCyl args={[0.0048, 0.0048, 0.008, 0.0008, 20]} />
        <Worn kind="brushed" color="#b9b6ad" seed={`sleeve${n}`} />
      </mesh>
      {/* Moulded body, slightly tapered */}
      <mesh position={[0, 0, 0.0145]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
        <RCyl args={[0.0068, 0.0078, 0.017, 0.0018, 24]} />
        <Worn kind="plastic" color={color} seed={`plug${n}`} {...glow} />
      </mesh>
      {/* Strain relief where the cord leaves the plug */}
      <mesh position={[0, exit * 0.0075, 0.0155]} castShadow>
        <RCyl args={[0.0034, 0.0042, 0.006, 0.001, 14]} />
        <Worn kind="rubber" color={color} seed={`relief${n}`} />
      </mesh>
      {/* Numbered cap, readable from the front */}
      <mesh position={[0, 0, 0.0232]}>
        <circleGeometry args={[0.0056, 24]} />
        <meshStandardMaterial map={ring} roughness={0.6} />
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
                  <RCyl args={[0.0105, 0.011, 0.008, 0.002, 28]} />
                  <Worn kind="brushed" color="#b8b4aa" seed={`jack${row}${i}`} />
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
            {c.d !== null && <Plug position={jackPos("d", c.d)} n={n} color={color} onClick={unplugAt("d", c.d)} active={active} exit={c.o !== null ? 1 : -1} />}
            {ends.length === 2 && <Cable from={ends[0]!} to={ends[1]!} color={color} hang={0.006} seed={`c${n}`} exitTo={1} />}
            {ends.length === 1 && (
              <>
                <Cable from={ends[0]!} to={parkPos(n)} color={color} hang={0.025} seed={`c${n}`} />
                <Plug position={parkPos(n)} n={n} color={color} raised={held} onClick={take} active={active} />
              </>
            )}
            {ends.length === 0 && <Cable from={parkPos(n)} to={[parkPos(n)[0] + 0.012, PARK_Y - 0.02, 0.002]} color={color} hang={0.012} seed={`c${n}`} />}
          </group>
        );
      })}

      {/* ÉTABLIR lever */}
      <group position={[0.085, -0.088, 0]}>
        <mesh position={[0, 0, 0.004]}>
          <boxGeometry args={[0.05, 0.03, 0.008]} />
          <Worn kind="metal" color="#2a2c2e" seed="estbase" roughness={0.5} />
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
            <RCyl args={[0.0034, 0.0042, 0.028, 0.0012, 16]} />
            <Worn kind="brushed" color="#c4c0b6" seed="estrod" />
          </mesh>
          <mesh position={[0, 0, 0.03]}>
            <sphereGeometry args={[0.008, 24, 18]} />
            <Worn kind="plastic" color="#1a1a1a" seed="estknob" roughness={0.35} />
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
