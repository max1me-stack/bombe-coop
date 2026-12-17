import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { playCordRustle, playLever, playPlug } from "../../audio/sfx";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { fitText, makeCanvasTexture, makeWornStencil, MONO_FONT, stampText } from "../../three/textures";
import { Rng } from "../../core/rng";
import { RCyl, Screw, slotFaceTexture, Worn } from "../../three/wear";
import { ease, hoverProps, onPart, type BombViewProps } from "../view";
import { CORD_COUNT, type PatchAction, type PatchState, type Station } from "./logic";

const JACK_X = [-0.1, -0.05, 0, 0.05, 0.1];
const ROW_Y = { o: 0.06, d: -0.005 } as const;
const PARK_Y = -0.095;
const PARK_X = [-0.09, -0.045, 0];
/** Sheath colours: decorative only, never used by the rules. */
const CORD_COLORS = ["#1c1c1c", "#d8b21e", "#2c5ea8"];

/** Jack socket (lathe, traced outside → in so normals face out): collar with a rolled edge and a 7 mm bore. */
function jackGeometry(): THREE.LatheGeometry {
  const v = (r: number, h: number) => new THREE.Vector2(r, h);
  const g = new THREE.LatheGeometry(
    [
      v(0.0118, 0),
      v(0.0112, 0.0005),
      v(0.0112, 0.006),
      v(0.0108, 0.0072),
      v(0.0098, 0.0081),
      v(0.0075, 0.0084),
      v(0.0062, 0.0079),
      v(0.0056, 0.0068),
      v(0.0056, 0.001),
    ],
    40,
  );
  g.computeVertexNormals();
  return g;
}

function plateTexture(name: Station, barred: boolean) {
  return makeCanvasTexture(256, 80, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 80);
    g.addColorStop(0, "#c9a85a");
    g.addColorStop(1, "#8d7234");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 80);
    // Tarnish and finger marks on the brass.
    const rng = new Rng(`brass:${name}`);
    for (let i = 0; i < 12; i++) {
      const x = rng.next() * 256;
      const y = rng.next() * 80;
      const r = 10 + rng.next() * 30;
      const tg = ctx.createRadialGradient(x, y, 0, x, y, r);
      tg.addColorStop(0, `rgba(70,50,20,${0.1 + rng.next() * 0.2})`);
      tg.addColorStop(1, "rgba(70,50,20,0)");
      ctx.fillStyle = tg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = `rgba(255,240,200,${rng.next() * 0.12})`;
      ctx.fillRect(0, rng.next() * 80, 256, 1);
    }
    // Letters punched into the plate.
    const size = fitText(ctx, name, 232, 44, MONO_FONT);
    stampText(ctx, name, 128, 43, size, MONO_FONT, "rgba(35,25,10,0.92)");
    // Bevelled edge.
    ctx.strokeStyle = "rgba(255,235,180,0.35)";
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, 253, 77);
    ctx.strokeStyle = "rgba(40,28,10,0.5)";
    ctx.strokeRect(4, 4, 248, 72);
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

/** Painted stencil legend, worn like the rest of the crate's markings. */
function textTexture(text: string, w = 512, h = 64) {
  return makeWornStencil(text, { width: w, height: h });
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
/** exitTo 0: free end (the cord disappears over the panel edge into the crate). */
function Cable({ from, to, color, hang, seed, exitFrom = -1, exitTo = -1, live = false }: { from: V3; to: V3; color: string; hang: number; seed: string; exitFrom?: Exit; exitTo?: Exit | 0; live?: boolean }) {
  // Keyed on the coordinates, not the arrays: a re-render with the same ends must not rebuild the tube.
  const fk = from.join();
  const tk = to.join();
  const geo = useMemo(() => {
    // A cord in hand keeps the same temper while it follows the pointer (no flicker).
    const rng = new Rng(live ? `cable:${seed}` : `cable:${seed}:${fk}:${tk}`);
    const a = new THREE.Vector3(...exitOf(from, exitFrom));
    const b = exitTo === 0 ? new THREE.Vector3(...to) : new THREE.Vector3(...exitOf(to, exitTo));
    const pts: THREE.Vector3[] = [a, a.clone().add(new THREE.Vector3(0, exitFrom * 0.012, 0.004))];
    const a1 = pts[1]!;
    const b1 = exitTo === 0 ? b.clone().add(new THREE.Vector3(0, 0.012, 0.006)) : b.clone().add(new THREE.Vector3(0, exitTo * 0.012, 0.004));
    // Each cord has its own temper: how much it sags, bulges out and wanders.
    const free = exitTo === 0; // a free cord just falls over the edge
    const sag = free ? 0 : hang * (0.5 + rng.next() * 1.3);
    const reachEarly = Math.min(1, a.distanceTo(b) / 0.2);
    const reach = Math.min(1, a.distanceTo(b) / 0.2);
    const bulge = free ? 0.002 + reach * (0.01 + rng.next() * 0.012) : 0.012 + rng.next() * 0.035;
    const wander = free ? 0.001 : 0.008 + rng.next() * 0.014;
    // A long cord hanging from a jack takes one soft sideways bow (gravity, its own stiffness),
    // never an S: a single offset shared by the whole length.
    const bow = free ? (rng.next() - 0.5) * 0.035 * reachEarly : 0;
    const lean = (rng.next() - 0.5) * 0.6; // where along the cord the belly sits
    const n = free ? 3 : 6; // a hanging cord is one smooth curve
    const span = Math.min(1, a1.distanceTo(b1) / 0.12);
    const side = new THREE.Vector3().subVectors(b1, a1).cross(new THREE.Vector3(0, 0, 1)).normalize();
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const p = new THREE.Vector3().lerpVectors(a1, b1, t);
      const tb = Math.min(1, Math.max(0, t + lean * t * (1 - t)));
      const bell = Math.sin(Math.PI * tb);
      p.y -= sag * bell;
      p.z += bulge * bell;
      const w = (rng.next() - 0.5) * wander * bell * (0.4 + span) + bow * bell;
      if (side.lengthSq() > 0) p.addScaledVector(side, w);
      else p.x += w;
      p.z += (rng.next() - 0.5) * (free ? 0 : 0.008) * bell;
      pts.push(p);
    }
    pts.push(b1, b);
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    const segments = live ? 70 : 140; // rebuilt on every pointer move while held
    const radial = live ? 10 : 14;
    const radius = 0.0028;
    const g = new THREE.TubeGeometry(curve, segments, radius, radial, false);
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fk, tk, hang, seed, exitFrom, exitTo, live]);
  useEffect(() => () => geo.dispose(), [geo]);
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]) + hang * 2;
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <Worn kind="cable" color={color} seed={seed} repeat={[Math.max(1, Math.round(len * 18)), 1]} />
    </mesh>
  );
}

function Plug({ position, n, color, raised, onClick, active, exit = -1, ghost = false }: {
  exit?: Exit;
  /** Plug in the hand: drawn under the pointer but transparent to clicks, so the jack beneath gets them. */
  ghost?: boolean;
  position: V3;
  n: number;
  color: string;
  raised?: boolean;
  onClick: ReturnType<typeof onPart>;
  active: boolean;
}) {
  const ring = useMemo(() => ringTexture(n + 1), [n]);
  const glow = raised ? { emissive: "#ffcc66", emissiveIntensity: 0.35 } : {};
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    // Toggle both ways: the same plug becomes clickable again once it is put down.
    // (Leaving the override in place made a plug put down on its hook impossible to pick up again.)
    ref.current?.traverse((o) => {
      if (ghost) o.raycast = () => undefined;
      else delete (o as Partial<THREE.Object3D>).raycast; // back to the prototype's raycast
    });
  }, [ghost]);
  return (
    <group
      ref={ref}
      position={[position[0], position[1], position[2] + (raised ? 0.02 : 0)]}
      onClick={ghost ? undefined : onClick}
      {...(ghost ? {} : hoverProps(active))}
    >
      {/* Wider click zone around the plug */}
      <mesh position={[0, 0, 0.012]}>
        <sphereGeometry args={[0.0135, 12, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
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
  // Sounds follow what actually moved: a plug going in or out, a cord picked up.
  const plugged = state.cords.reduce((n, c) => n + (c.o !== null ? 1 : 0) + (c.d !== null ? 1 : 0), 0);
  const prevPlugged = useRef(plugged);
  const prevHeld = useRef(state.held);
  useEffect(() => {
    if (plugged !== prevPlugged.current) playPlug(plugged > prevPlugged.current);
    else if (state.held !== null && state.held !== prevHeld.current) playCordRustle();
    prevPlugged.current = plugged;
    prevHeld.current = state.held;
  }, [plugged, state.held]);
  const plates = useMemo(
    () => ({
      o: state.origins.map((s) => plateTexture(s, state.barred.includes(s))),
      d: state.dests.map((s) => plateTexture(s, state.barred.includes(s))),
    }),
    [state.origins, state.dests, state.barred],
  );
  const titles = useMemo(() => ({ o: textTexture("ORIGINE"), d: textTexture("DESTINATION"), est: textTexture("ÉTABLIR", 256, 64) }), []);
  const lever = useRef<THREE.Group>(null);
  const jackGeo = useMemo(jackGeometry, []);
  const estFace = useMemo(() => slotFaceTexture(200, 120, 30, 96, "#2a2c2e"), []);
  const leverDown = useRef(0);
  useFrame((_, dt) => {
    leverDown.current = Math.max(0, leverDown.current - dt);
    if (lever.current) {
      const target = leverDown.current > 0 ? 0.8 : -0.45;
      lever.current.rotation.x += (target - lever.current.rotation.x) * ease(14, dt);
    }
  });

  const jackPos = (row: "o" | "d", i: number): V3 => [JACK_X[i] ?? 0, ROW_Y[row], 0.006];
  const parkPos = (n: number): V3 => [PARK_X[n] ?? 0, PARK_Y, 0.004];
  // Seeds the cords' shapes from this board's own layout, so two boards never hang alike.
  const cordSeed = state.origins.join("") + state.dests.join("");
  // The plug in hand follows the pointer over the board; null until the pointer moves.
  const root = useRef<THREE.Group>(null);
  const [hand, setHand] = useState<V3 | null>(null);
  // Leaving the board (or putting the cord down) sends the loose plug back to its hook; it follows
  // the pointer again as soon as the pointer moves over the board.
  useEffect(() => {
    if (state.held === null || !active) setHand(null);
  }, [state.held, active]);
  // Leaving the board puts the cord down: it does not jump back into the hand on return.
  useEffect(() => {
    if (!active && state.held !== null) onAction({ type: "release" });
  }, [active, state.held, onAction]);
  const freeEnd = (n: number): V3 => {
    const r = new Rng(`free:${cordSeed}:${n}`);
    return [(PARK_X[n] ?? 0) + (r.next() - 0.5) * 0.04, -0.142, -0.008];
  };

  return (
    <group ref={root}>
      {/* Pointer catcher for the plug in hand, at the plug's height so the plug sits right under the
          pointer. It has no click handler: clicks go through it to the jack behind. */}
      {active && state.held !== null && (
        <mesh
          position={[0, 0, 0.03]}
          onPointerMove={(e) => {
            if (!root.current) return;
            const p = root.current.worldToLocal(e.point.clone());
            setHand([Math.max(-0.12, Math.min(0.12, p.x)), Math.max(-0.125, Math.min(0.12, p.y)), 0.004]);
          }}
        >
          <planeGeometry args={[0.27, 0.27]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
      {/* Clicking the board anywhere but a jack or a plug lets the plug in hand go, unplugged (just above
          the panel, behind every part, so the parts get their clicks first). */}
      {active && state.held !== null && (
        <mesh position={[0, 0, 0.0006]} onClick={onPart(active, () => onAction({ type: "drop" }))}>
          <planeGeometry args={[0.27, 0.27]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
      {(["o", "d"] as const).map((row) => (
        <group key={row}>
          <mesh position={[0, row === "o" ? ROW_Y.o + 0.042 : ROW_Y.d - 0.042, 0.001]}>
            <planeGeometry args={[0.16, 0.02]} />
            <meshStandardMaterial map={titles[row]} transparent roughness={0.85} />
          </mesh>
          {JACK_X.map((x, i) => (
            <group key={i}>
              {/* Jack socket */}
              <group position={[x, ROW_Y[row], 0]} onClick={onPart(active, () => onAction({ type: "jack", row, index: i }))} {...hoverProps(active)}>
                {/* Nickel socket: rounded collar and a real bore going into the board */}
                <mesh geometry={jackGeo} rotation={[Math.PI / 2, 0, 0]}>
                  <Worn kind="brushed" color="#b8b4aa" seed={`jack${row}${i}`} />
                </mesh>
                <mesh position={[0, 0, 0.0012]}>
                  <circleGeometry args={[0.0056, 20]} />
                  <meshStandardMaterial color="#020202" roughness={0.9} />
                </mesh>
                {/* Wider click zone around the socket, so a slightly off click still lands */}
                <mesh position={[0, 0, 0.006]}>
                  <circleGeometry args={[0.0145, 24]} />
                  <meshBasicMaterial transparent opacity={0} depthWrite={false} />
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
        // A cord has two plugs. The one in hand follows the pointer; the other waits on the hook.
        // Plugging puts the plug in hand into the jack and empties the hand.
        const ends: V3[] = [];
        if (c.o !== null) ends.push(jackPos("o", c.o));
        if (c.d !== null) ends.push(jackPos("d", c.d));
        const take = onPart(active, () => onAction({ type: "take", cord: n }));
        // A plug pulled out stays where it is, in the hand, until the pointer moves (no detour by the hook).
        const unplugAt = (row: "o" | "d", idx: number) =>
          onPart(active, () => {
            setHand(jackPos(row, idx));
            onAction({ type: "jack", row, index: idx });
          });
        const inHand = held && !!hand;
        const handPos: V3 = inHand && hand ? hand : parkPos(n);
        const hook = parkPos(n);
        return (
          <group key={n}>
            {c.o !== null && <Plug position={jackPos("o", c.o)} n={n} color={color} onClick={unplugAt("o", c.o)} active={active} />}
            {c.d !== null && <Plug position={jackPos("d", c.d)} n={n} color={color} onClick={unplugAt("d", c.d)} active={active} exit={c.o !== null ? 1 : -1} />}
            {ends.length === 2 && <Cable from={ends[0]!} to={ends[1]!} color={color} hang={0.012} seed={`c${n}${cordSeed}`} exitTo={1} />}
            {ends.length === 1 && (
              <>
                <Cable from={ends[0]!} to={handPos} color={color} hang={0.025} seed={`c${n}${cordSeed}`} live={inHand} />
                <Plug position={handPos} n={n} color={color} raised={held} onClick={take} active={active} ghost={inHand} />
              </>
            )}
            {ends.length === 0 && !inHand && (
              <>
                <Plug position={hook} n={n} color={color} raised={held} onClick={take} active={active} />
                <Cable from={hook} to={freeEnd(n)} color={color} hang={0.01} seed={`free${n}${cordSeed}`} exitTo={0} />
              </>
            )}
            {ends.length === 0 && inHand && (
              <>
                {/* First plug in hand, its cord running back to the second plug still on the hook */}
                <Plug position={handPos} n={n} color={color} raised onClick={take} active={active} ghost />
                <Cable from={handPos} to={hook} color={color} hang={0.03} seed={`c${n}${cordSeed}`} live />
                <Plug position={hook} n={n} color={color} onClick={take} active={active} />
              </>
            )}
            {/* Clicking the hook while the plug is in hand puts the cord back */}
            {inHand && ends.length === 1 && (
              <mesh position={hook} onClick={take}>
                <boxGeometry args={[0.02, 0.03, 0.03]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* ÉTABLIR lever */}
      <group position={[0.085, -0.088, 0]}>
        <mesh position={[0, 0, 0.004]}>
          <boxGeometry args={[0.05, 0.03, 0.008]} />
          <Worn kind="metal" color="#2a2c2e" seed="estbase" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.0081]}>
          <planeGeometry args={[0.05, 0.03]} />
          <meshStandardMaterial map={estFace} roughness={0.55} metalness={0.4} />
        </mesh>
        <Screw position={[-0.019, 0, 0.0082]} size={0.0055} />
        <Screw position={[0.019, 0, 0.0082]} size={0.0055} />
        <group
          ref={lever}
          position={[0, 0, 0.004]}
          onClick={onPart(active, () => {
            leverDown.current = 0.5;
            playLever();
            onAction({ type: "establish" });
          })}
          {...hoverProps(active)}
        >
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.0028, 0.0028, 0.012, 16]} />
            <meshStandardMaterial color="#111" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, 0.016]} rotation={[Math.PI / 2, 0, 0]}>
            <RCyl args={[0.0034, 0.0042, 0.028, 0.0012, 16]} />
            <Worn kind="brushed" color="#c4c0b6" seed="estrod" />
          </mesh>
          <mesh position={[0, 0, 0.032]}>
            <sphereGeometry args={[0.008, 24, 18]} />
            <Worn kind="plastic" color="#1a1a1a" seed="estknob" roughness={0.35} />
          </mesh>
        </group>
        <mesh position={[0, -0.023, 0.001]}>
          <planeGeometry args={[0.06, 0.014]} />
          <meshStandardMaterial map={titles.est} transparent roughness={0.85} />
        </mesh>
      </group>
    </group>
  );
}
