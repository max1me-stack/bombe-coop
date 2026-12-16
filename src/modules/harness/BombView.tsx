import { useEffect, useMemo, useRef, useState } from "react";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { playCut } from "../../audio/sfx";
import { Rng } from "../../core/rng";
import { MONO_FONT, makeCanvasTexture } from "../../three/textures";
import { Screw, Worn } from "../../three/wear";
import { onPart, type BombViewProps } from "../view";
import { LETTERS, TERMINALS, type HarnessAction, type HarnessState, type Wire, type WireColour } from "./logic";

const STRIP_X = 0.088;
const TERM_Y = Array.from({ length: TERMINALS }, (_, i) => 0.09 - i * 0.036);
const TERM_Z = 0.013;
const WIRE_R = 0.0032;

/** Cloth sleeve colours (palette validated by Max: black, white, yellow, blue, grey). */
const RGB: Record<WireColour, string> = { black: "#161616", white: "#e9e6dc", yellow: "#e2b21c", blue: "#2353b5", grey: "#8b8e91" };

/** Braided cloth sleeve with an optional spiral tracer, one texture per colour pair. */
const sleeves = new Map<string, THREE.CanvasTexture>();
function sleeveTexture(main: WireColour, stripe: WireColour | null) {
  const key = `${main}/${stripe}`;
  let t = sleeves.get(key);
  if (t) return t;
  const W = 256;
  const H = 64;
  t = makeCanvasTexture(W, H, (ctx) => {
    ctx.fillStyle = RGB[main];
    ctx.fillRect(0, 0, W, H);
    if (stripe) {
      // Spiral tracer: a diagonal band that wraps around the sleeve.
      ctx.fillStyle = RGB[stripe];
      for (const off of [-W, 0, W]) {
        ctx.beginPath();
        ctx.moveTo(off + 40, 0);
        ctx.lineTo(off + 110, 0);
        ctx.lineTo(off + 110 + W, H);
        ctx.lineTo(off + 40 + W, H);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Braid: small diagonal weave marks, light and dark.
    const rng = new Rng("sleeve");
    for (let i = 0; i < 1400; i++) {
      const x = rng.next() * W;
      const y = rng.next() * H;
      ctx.fillStyle = rng.chance(0.5) ? "rgba(0,0,0,0.18)" : "rgba(255,255,255,0.1)";
      ctx.fillRect(x, y, 3, 1.5);
    }
    // Rounded shading across the sleeve.
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(0,0,0,0.25)");
    g.addColorStop(0.5, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.25)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  sleeves.set(key, t);
  return t;
}

/** Path of a wire from its left terminal to its right one, arching away from the board. */
function wireCurve(w: Wire, height: number) {
  const a = new THREE.Vector3(-STRIP_X + 0.006, TERM_Y[w.from]!, TERM_Z);
  const b = new THREE.Vector3(STRIP_X - 0.006, TERM_Y[w.to]!, TERM_Z);
  return new THREE.CubicBezierCurve3(a, new THREE.Vector3(-0.035, a.y, height), new THREE.Vector3(0.035, b.y, height), b);
}

/** Tube along part of a curve, optionally bent away at the cut end. */
function tube(curve: THREE.Curve<THREE.Vector3>, t0: number, t1: number, spread: number, cutEnd: 0 | 1, hitOnly = false) {
  const pts: THREE.Vector3[] = [];
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    const p = curve.getPoint(t);
    // The two cut ends spring apart: more the closer to the cut.
    const k = cutEnd === 1 ? i / n : 1 - i / n;
    p.z += spread * k * k;
    p.x += (cutEnd === 1 ? -1 : 1) * spread * 0.6 * k * k;
    pts.push(p);
  }
  const path = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(path, hitOnly ? 24 : 64, hitOnly ? WIRE_R * 2.4 : WIRE_R, hitOnly ? 6 : 10, false);
  return { geo: g, end: pts[cutEnd === 1 ? n : 0]!, length: path.getLength() };
}

function WireMesh({ w, cut, height, active, onCut }: { w: Wire; cut: boolean; height: number; active: boolean; onCut(): void }) {
  const [hover, setHover] = useState(false);
  const curve = useMemo(() => wireCurve(w, height), [w, height]);
  const tex = useMemo(() => {
    const t = sleeveTexture(w.main, w.stripe).clone();
    t.needsUpdate = true;
    return t;
  }, [w.main, w.stripe]);
  const parts = useMemo(() => (cut ? [tube(curve, 0, 0.47, 0.008, 1), tube(curve, 0.53, 1, 0.008, 0)] : [tube(curve, 0, 1, 0, 1)]), [curve, cut]);
  // Fatter invisible sleeve around the wire: easier to hit than the 6 mm wire itself.
  const hit = useMemo(() => tube(curve, 0.08, 0.92, 0, 1, true).geo, [curve]);
  useEffect(() => {
    // About one spiral turn every 2.5 cm of wire.
    tex.repeat.set(parts[0]!.length / 0.025, 1);
  }, [tex, parts]);
  const glow = hover && active && !cut;
  return (
    <group>
      {parts.map((p, k) => (
        <mesh key={k} geometry={p.geo} castShadow>
          <meshStandardMaterial map={tex} roughness={0.92} emissive={glow ? "#ffffff" : "#000000"} emissiveIntensity={glow ? 0.18 : 0} />
        </mesh>
      ))}
      {!cut && (
        <mesh
          geometry={hit}
          onClick={onPart(active && !cut, onCut)}
          onPointerOver={(e) => {
            if (!active || cut) return;
            e.stopPropagation();
            setHover(true);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHover(false);
            document.body.style.cursor = "";
          }}
        >
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
      {/* Bare copper strands at the cut ends */}
      {cut &&
        parts.map((p, k) => (
          <mesh key={`cu${k}`} position={p.end}>
            <sphereGeometry args={[WIRE_R * 0.75, 10, 8]} />
            <meshStandardMaterial color="#c07a40" metalness={0.9} roughness={0.35} />
          </mesh>
        ))}
      {/* Ring terminals under the screws */}
      {[curve.getPoint(0), curve.getPoint(1)].map((p, k) => (
        <mesh key={`lug${k}`} position={[p.x + (k ? 0.004 : -0.004), p.y, p.z - 0.0005]} rotation={[0, 0, 0]}>
          <torusGeometry args={[0.0042, 0.0012, 8, 20]} />
          <meshStandardMaterial color="#b58a4c" metalness={0.9} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function stripLabels(left: boolean) {
  return makeCanvasTexture(64, 512, (ctx) => {
    ctx.font = `bold 40px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    TERM_Y.forEach((y, i) => {
      const cy = 256 - (y / 0.12) * 256;
      const s = left ? String(i + 1) : LETTERS[i]!;
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillText(s, 33, cy + 2);
      ctx.fillStyle = "#e6e1d2";
      ctx.fillText(s, 32, cy);
    });
  });
}

function Strip({ left }: { left: boolean }) {
  const x = left ? -STRIP_X : STRIP_X;
  const labels = useMemo(() => stripLabels(left), [left]);
  return (
    <group>
      <RoundedBox args={[0.022, 0.214, 0.01]} radius={0.002} smoothness={3} position={[x, 0, 0.005]}>
        <Worn kind="plastic" color="#1f1c19" seed={`strip${left}`} roughness={0.45} />
      </RoundedBox>
      {TERM_Y.map((y, i) => (
        <group key={i} position={[x, y, 0.01]}>
          <mesh position={[0, 0, 0.0008]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0062, 0.0062, 0.0016, 24]} />
            <meshStandardMaterial color="#b9a06a" metalness={0.9} roughness={0.35} />
          </mesh>
          <Screw position={[0, 0, 0.0036]} size={0.0068} color="#c9b27a" />
        </group>
      ))}
      <mesh position={[left ? x - 0.024 : x + 0.024, 0, 0.0005]}>
        <planeGeometry args={[0.03, 0.24]} />
        <meshStandardMaterial map={labels} transparent roughness={0.8} />
      </mesh>
    </group>
  );
}

export function HarnessBombView({ state, onAction, active }: BombViewProps<HarnessState, HarnessAction>) {
  // Crossing wires arch at different heights so they never pass through each other.
  const heights = useMemo(() => {
    const rng = new Rng(state.wires.map((w) => `${w.from}${w.to}`).join(""));
    const order = rng.shuffle(state.wires.map((_, i) => i));
    return state.wires.map((_, i) => 0.016 + order.indexOf(i) * 0.0065);
  }, [state.wires]);
  const cutKey = state.cut.filter(Boolean).length;
  const prevCut = useRef(cutKey);
  useEffect(() => {
    if (cutKey > prevCut.current) playCut();
    prevCut.current = cutKey;
  }, [cutKey]);
  return (
    <group>
      {/* Fibre board behind the harness */}
      <mesh position={[0, 0, 0.0004]}>
        <planeGeometry args={[0.2, 0.236]} />
        <meshStandardMaterial color="#55585a" roughness={0.85} />
      </mesh>
      <Strip left />
      <Strip left={false} />
      {state.wires.map((w, i) => (
        <WireMesh key={i} w={w} cut={state.cut[i] ?? false} height={heights[i]!} active={active} onCut={() => onAction({ type: "cut", wire: i })} />
      ))}
    </group>
  );
}
