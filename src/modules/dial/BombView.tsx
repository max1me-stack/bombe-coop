import { useEffect, useMemo, useRef } from "react";
import { playDial, playHandset } from "../../audio/sfx";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rng } from "../../core/rng";
import { MONO_FONT, fitText, makeCanvasTexture, makeEmbossedTape, stampText } from "../../three/textures";
import { RoundedBox } from "@react-three/drei";
import { RCyl, Screw, Worn } from "../../three/wear";
import { ease, frameStep, hoverProps, onPart, type BombViewProps } from "../view";
import type { DialAction, DialState } from "./logic";

const DIAL_R = 0.085;
const DIAL_CENTER: [number, number] = [-0.03, -0.025];
const HOLE_RING = 0.7; // × radius
const HOLE_R = 0.14; // × radius
/** Hole k (digit 1..9 then 0) sits at -30° + 30°·k (counter-clockwise from 3 o'clock). */
const holeAngleDeg = (k: number) => -30 + 30 * k;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

/**
 * Enamelled number plate under the finger wheel: digits show through the holes, 4 mm below the wheel.
 * Shadows are baked where the wheel overhangs so the holes read as wells, not as stickers.
 */
function plateTexture() {
  return makeCanvasTexture(512, 512, (ctx) => {
    const c = 256;
    const R = 256;
    ctx.fillStyle = "#e6dcc0";
    ctx.fillRect(0, 0, 512, 512);
    const rng = new Rng("dial-plate");
    // Aged enamel: yellowed patches and fine crazing.
    for (let i = 0; i < 40; i++) {
      const x = rng.next() * 512;
      const y = rng.next() * 512;
      const r = 10 + rng.next() * 50;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(170,140,80,${0.05 + rng.next() * 0.08})`);
      g.addColorStop(1, "rgba(170,140,80,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.strokeStyle = "rgba(90,70,40,0.18)";
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 60; i++) {
      let x = rng.next() * 512;
      let y = rng.next() * 512;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 4; j++) {
        x += (rng.next() - 0.5) * 30;
        y += (rng.next() - 0.5) * 30;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    DIGITS.forEach((digit, k) => {
      const a = (-holeAngleDeg(k) * Math.PI) / 180; // canvas y points down
      const x = c + Math.cos(a) * R * HOLE_RING;
      const y = c + Math.sin(a) * R * HOLE_RING;
      // Printed digit, slightly soft (letterpress on enamel).
      ctx.fillStyle = "#151310";
      ctx.font = `bold 40px ${MONO_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 1.5;
      ctx.fillText(String(digit), x, y + 3);
      ctx.shadowBlur = 0;
      // Contact shadow inside the well: darker under the top-right wall (the lamp comes from the top right).
      const hr = R * HOLE_R;
      // Ambient occlusion: the bottom of a 7 mm well only gets light from straight above.
      const ao = ctx.createRadialGradient(x, y, hr * 0.35, x, y, hr * 1.02);
      ao.addColorStop(0, "rgba(0,0,0,0)");
      ao.addColorStop(0.6, "rgba(0,0,0,0.35)");
      ao.addColorStop(1, "rgba(0,0,0,0.92)");
      ctx.fillStyle = ao;
      ctx.beginPath();
      ctx.arc(x, y, hr * 1.1, 0, Math.PI * 2);
      ctx.fill();
      const g = ctx.createRadialGradient(x - hr * 0.35, y + hr * 0.35, hr * 0.5, x, y, hr * 1.05);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.7, "rgba(0,0,0,0.25)");
      g.addColorStop(1, "rgba(0,0,0,0.55)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, hr * 1.1, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}

/** Finger wheel: a real plate with ten drilled holes and rounded edges. */
/** Built once and shared by every dial on the bomb: triangulating the drilled plate is the costly part. */
let wheelCache: THREE.ExtrudeGeometry | null = null;
function wheelGeometry(): THREE.ExtrudeGeometry {
  if (wheelCache) return wheelCache;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, DIAL_R * 0.97, 0, Math.PI * 2, false);
  DIGITS.forEach((_, k) => {
    const a = (holeAngleDeg(k) * Math.PI) / 180;
    const hole = new THREE.Path();
    hole.absarc(Math.cos(a) * DIAL_R * HOLE_RING, Math.sin(a) * DIAL_R * HOLE_RING, DIAL_R * HOLE_R, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  });
  wheelCache = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0065,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0008,
    bevelSegments: 3,
    curveSegments: 40, // per arc: the holes are small, smooth shading hides the facets
  });
  return wheelCache;
}

/** Handset: a moulded handle bowed towards the panel, thicker towards both cups. */
const HANDSET_END = 0.064;
let handleCache: THREE.TubeGeometry | null = null;
const CUP_FLOOR = 0.0145; // depth of the grille floor along the cup axis
const CUP_INNER = 0.0138;

function handleGeometry(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -HANDSET_END - 0.004, 0.016),
    new THREE.Vector3(0, -0.04, 0.006),
    new THREE.Vector3(0, 0, 0.001),
    new THREE.Vector3(0, 0.04, 0.006),
    new THREE.Vector3(0, HANDSET_END + 0.004, 0.016),
  ]);
  const segments = 80;
  const radial = 20;
  const g = new THREE.TubeGeometry(curve, segments, 0.0075, radial, false);
  // Swell towards the cups, slightly oval section (wider than deep), like a moulded grip.
  const pos = g.attributes.position as THREE.BufferAttribute;
  const centre = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPointAt(u, centre);
    const swell = 1 + 0.32 * Math.pow(Math.abs(u - 0.5) * 2, 3);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(centre);
      v.x *= swell * 1.12;
      v.y *= swell;
      v.z *= swell * 0.9;
      v.add(centre);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Ear/mouth cup: flared bowl with a rolled rim and a recessed floor (lathe around its own axis). */
function cupGeometry(): THREE.LatheGeometry {
  const p = (r: number, h: number) => new THREE.Vector2(r, h);
  const pts = [
    p(0.0001, -0.004),
    p(0.0085, -0.004),
    p(0.0105, 0.002),
    p(0.0145, 0.009),
    p(0.0168, 0.0145),
    p(0.0176, 0.0168),
    p(0.0172, 0.0185),
    p(0.016, 0.0192),
    p(0.0147, 0.0186),
    p(0.0141, 0.017),
    p(CUP_INNER, CUP_FLOOR),
    p(0.0001, CUP_FLOOR),
  ];
  const g = new THREE.LatheGeometry(pts, 48);
  g.computeVertexNormals();
  return g;
}

/** Grille discs: dark drilled holes with a lit lower edge, plus a matching bump map. */
function grilleTextures(kind: "ear" | "mouth") {
  const holes: Array<[number, number, number]> = [];
  const c = 128;
  if (kind === "ear") {
    // Hexagonal cluster.
    const step = 22;
    for (let row = -4; row <= 4; row++)
      for (let col = -4; col <= 4; col++) {
        const x = c + col * step + (row % 2 ? step / 2 : 0);
        const y = c + row * step * 0.87;
        if (Math.hypot(x - c, y - c) < 92) holes.push([x, y, 6.5]);
      }
  } else {
    // Concentric rings around a centre hole.
    holes.push([c, c, 8]);
    for (const [ring, n] of [
      [34, 8],
      [62, 14],
      [88, 20],
    ] as const)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        holes.push([c + Math.cos(a) * ring, c + Math.sin(a) * ring, 7]);
      }
  }
  const map = makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#1c1c1c";
    ctx.fillRect(0, 0, 256, 256);
    const rng = new Rng(`grille-${kind}`);
    for (let i = 0; i < 1500; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rng.next() * 0.05})`;
      ctx.fillRect(rng.next() * 256, rng.next() * 256, 1, 1);
    }
    for (const [x, y, r] of holes) {
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      // Chamfer catching the lamp on the lower-left edge.
      ctx.strokeStyle = "rgba(160,160,160,0.45)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, r + 0.8, Math.PI * 0.55, Math.PI * 1.15);
      ctx.stroke();
    }
    // Dust settled in the bowl edge.
    const g = ctx.createRadialGradient(c, c, 90, c, c, 128);
    g.addColorStop(0, "rgba(90,85,70,0)");
    g.addColorStop(1, "rgba(90,85,70,0.35)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
  const bump = makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, 256, 256);
    for (const [x, y, r] of holes) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r + 1.5);
      g.addColorStop(0, "#000");
      g.addColorStop(0.75, "#101010");
      g.addColorStop(1, "#808080");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  bump.colorSpace = THREE.NoColorSpace;
  return { map, bump };
}

/** Where the coiled cord enters the panel, in cradle coordinates. */
const COIL_END: [number, number] = [-0.022, -0.112];

/** Coiled handset cord: a helix wound around a sagging centre line. `lift` = handset raised off its forks. */
let coilCache: { rest: THREE.TubeGeometry; lifted: THREE.TubeGeometry } | null = null;
function sharedCoils() {
  coilCache ??= { rest: coilGeometry(0), lifted: coilGeometry(0.045) };
  return coilCache;
}

function coilGeometry(lift: number): THREE.TubeGeometry {
  const a = new THREE.Vector3(0.0, -HANDSET_END - 0.012, 0.012 + 0.012 + lift);
  const b = new THREE.Vector3(COIL_END[0], COIL_END[1], 0.004);
  const pts: THREE.Vector3[] = [];
  const turns = 11;
  const steps = 360;
  const dir = new THREE.Vector3().subVectors(b, a).normalize();
  const u = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 0, 1)).normalize();
  const v = new THREE.Vector3().crossVectors(dir, u).normalize();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = new THREE.Vector3().lerpVectors(a, b, t);
    c.z += Math.sin(Math.PI * t) * (0.008 + lift * 0.3); // the coil bellies out
    // Straight tails at both ends, coils in between.
    const coilT = Math.min(1, Math.max(0, (t - 0.06) / 0.88));
    const r = 0.0042 * Math.sin(Math.PI * coilT) ** 0.25;
    const th = coilT * turns * Math.PI * 2;
    c.addScaledVector(u, Math.cos(th) * r).addScaledVector(v, Math.sin(th) * r);
    pts.push(c);
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 900, 0.0011, 6, false);
}

/** Maker's mark moulded in the grip: same black, only the relief shows it. */
function markTextures() {
  const draw = (bump: boolean) =>
    makeCanvasTexture(256, 64, (ctx) => {
      ctx.clearRect(0, 0, 256, 64);
      if (bump) {
        ctx.fillStyle = "#404040";
        ctx.fillRect(0, 0, 256, 64);
      }
      ctx.font = `bold 34px ${MONO_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = bump ? "#ffffff" : "rgba(60,60,58,0.55)";
      ctx.fillText("S-D  TA-64", 128, 34);
    });
  return { map: draw(false), bump: draw(true) };
}

function cardTexture() {
  return makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#ece4cc";
    ctx.fillRect(0, 0, 256, 256);
    const rng = new Rng("dial-card");
    for (let i = 0; i < 1500; i++) {
      ctx.fillStyle = `rgba(120,100,60,${rng.next() * 0.12})`;
      ctx.fillRect(rng.next() * 256, rng.next() * 256, 1, 1);
    }
    ctx.fillStyle = "#2a2722";
    ctx.font = `bold 30px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CENTRAL", 128, 108);
    ctx.fillText("SECTION D", 128, 146);
  });
}

/** Embossed vinyl tape, stuck on by hand. */
function labelTexture(text: string) {
  return makeEmbossedTape(text);
}

function engravedTexture(text: string) {
  return makeCanvasTexture(256, 64, (ctx) => {
    ctx.fillStyle = "#6d6a60";
    ctx.fillRect(0, 0, 256, 64);
    const size = fitText(ctx, text, 226, 34, MONO_FONT);
    stampText(ctx, text, 128, 34, size);
  });
}

export function DialBombView({ state, onAction, active }: BombViewProps<DialState, DialAction>) {
  const plate = useMemo(plateTexture, []);
  const card = useMemo(cardTexture, []);
  const wheelGeo = useMemo(wheelGeometry, []);
  const handleGeo = useMemo(() => (handleCache ??= handleGeometry()), []);
  const coil = useMemo(sharedCoils, []);
  const mark = useMemo(markTextures, []);
  const cupGeo = useMemo(cupGeometry, []);
  const grilles = useMemo(() => ({ ear: grilleTextures("ear"), mouth: grilleTextures("mouth") }), []);
  const dialRef = useRef<THREE.Group>(null);
  const label = useMemo(() => labelTexture(`${state.codeName} ${state.callDigit}`), [state.codeName, state.callDigit]);
  const offHookTex = useMemo(() => engravedTexture("▲ DÉCROCHÉ"), []);
  const wheelRef = useRef<THREE.Group>(null);
  const handsetRef = useRef<THREE.Group>(null);
  /** Animation: target angle (rad, clockwise) then return. */
  const anim = useRef<{ target: number; phase: "out" | "back" | "idle"; angle: number }>({ target: 0, phase: "idle", angle: 0 });

  useFrame((_, dt) => {
    const a = anim.current;
    if (a.phase === "out") {
      a.angle = Math.min(a.target, a.angle + frameStep(dt) * 9);
      if (a.angle >= a.target) a.phase = "back";
    } else if (a.phase === "back") {
      a.angle = Math.max(0, a.angle - frameStep(dt) * 4.5); // the spring returns slower
      if (a.angle <= 0) a.phase = "idle";
    }
    if (wheelRef.current) wheelRef.current.rotation.z = -a.angle;
    const h = handsetRef.current;
    if (h) {
      const lift = state.offHook ? 1 : 0;
      h.position.z += (0.012 + lift * 0.045 - h.position.z) * ease(12, dt);
      h.rotation.y += (lift * 0.5 - h.rotation.y) * ease(12, dt);
    }
  });

  // Handset sound only when it really moves (state change), not on every click.
  const prevHook = useRef(state.offHook);
  useEffect(() => {
    if (prevHook.current !== state.offHook) playHandset(state.offHook);
    prevHook.current = state.offHook;
  }, [state.offHook]);

  const onWheel = onPart(active, (e) => {
    if (anim.current.phase !== "idle" || !dialRef.current) return;
    // Hit point in the (fixed) dial frame, in radii: the wheel is at rest when idle.
    const local = dialRef.current.worldToLocal(e.point.clone());
    const x = local.x / DIAL_R;
    const y = local.y / DIAL_R;
    const r = Math.hypot(x, y);
    if (Math.abs(r - HOLE_RING) > HOLE_R * 1.3) return;
    const ang = (Math.atan2(y, x) * 180) / Math.PI;
    const k = DIGITS.findIndex((_, i) => {
      const d = Math.abs(((ang - holeAngleDeg(i) + 540) % 360) - 180);
      return d < 13;
    });
    if (k < 0) return;
    const target = ((k + 1) * 30 * Math.PI) / 180;
    anim.current = { target, phase: "out", angle: 0 };
    playDial(k + 1, target / 9, target / 4.5); // same speeds as the animation above
    onAction({ type: "dial", digit: DIGITS[k] as number });
  });

  return (
    <group>
      {/* Dymo label */}
      <group position={[-0.03, 0.105, 0]} rotation={[0, 0, 0.012]}>
        <RoundedBox args={[0.15, 0.026, 0.0012]} radius={0.0005} smoothness={2} position={[0, 0, 0.0006]}>
          <meshStandardMaterial color="#141516" roughness={0.35} />
        </RoundedBox>
        <mesh position={[0, 0, 0.00125]}>
          <planeGeometry args={[0.148, 0.025]} />
          <meshStandardMaterial map={label.map} bumpMap={label.bump} bumpScale={0.0012} roughness={0.32} />
        </mesh>
      </group>

      {/* Rotary dial */}
      <group position={[DIAL_CENTER[0], DIAL_CENTER[1], 0]}>
        <mesh position={[0, 0, 0.004]} rotation={[Math.PI / 2, 0, 0]}>
          <RCyl args={[DIAL_R * 1.05, DIAL_R * 1.07, 0.008, 0.0025, 64]} />
          <Worn kind="plastic" color="#d9d3bf" seed="bezel" />
        </mesh>
        <group ref={dialRef} onClick={onWheel} {...hoverProps(active)}>
          {/* Number plate, seen through the holes */}
          <mesh position={[0, 0, 0.0082]}>
            <circleGeometry args={[DIAL_R, 64]} />
            <meshStandardMaterial map={plate} roughness={0.6} color="#cfc8b4" />
          </mesh>
          <group ref={wheelRef} position={[0, 0, 0.0102]}>
            <mesh geometry={wheelGeo}>
              <Worn kind="plastic" color="#141414" seed="wheel" roughness={0.22} repeat={[10, 10]} />
            </mesh>
          </group>
          {/* Fixed centre card under a chrome ring */}
          <mesh position={[0, 0, 0.0178]}>
            <circleGeometry args={[DIAL_R * 0.34, 48]} />
            <meshStandardMaterial map={card} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0, 0.0178]}>
            <torusGeometry args={[DIAL_R * 0.35, 0.0016, 10, 64]} />
            <Worn kind="brushed" color="#cfcbc2" seed="cardring" />
          </mesh>
        </group>
        {/* Finger stop at -60° */}
        <mesh
          position={[Math.cos((-60 * Math.PI) / 180) * DIAL_R * 0.98, Math.sin((-60 * Math.PI) / 180) * DIAL_R * 0.98, 0.0195]}
          rotation={[0, 0, (-60 * Math.PI) / 180]}
        >
          <boxGeometry args={[0.022, 0.005, 0.008]} />
          <Worn kind="brushed" color="#c9c9c9" seed="stop" />
        </mesh>
      </group>

      {/* Cradle: screwed base plate and two forks holding the handle */}
      {/* Scaled up so the handset is as long as the dial is wide */}
      <group position={[0.1, 0.0, 0]} scale={1.22}>
        <RoundedBox args={[0.036, 0.12, 0.004]} radius={0.0015} smoothness={3} position={[0, 0, 0.002]}>
          <Worn kind="metal" color="#2a2c2e" seed="cradlebase" roughness={0.55} />
        </RoundedBox>
        {[
          [-0.012, 0.052],
          [0.012, 0.052],
          [-0.012, -0.052],
          [0.012, -0.052],
        ].map(([sx, sy]) => (
          <Screw key={`${sx}${sy}`} position={[sx as number, sy as number, 0.0045]} size={0.005} />
        ))}
        <mesh position={[0, 0, 0.0041]}>
          <planeGeometry args={[0.032, 0.01]} />
          <meshStandardMaterial map={offHookTex} />
        </mesh>
        {[-1, 1].map((k) => (
          <group key={k} position={[0, k * 0.036, 0.004]}>
            {[-1, 1].map((s) => (
              <RoundedBox key={s} args={[0.005, 0.009, 0.016]} radius={0.0018} smoothness={3} position={[s * 0.0105, 0, 0.008]}>
                <Worn kind="plastic" color="#1a1a1a" seed={`fork${k}${s}`} roughness={0.4} />
              </RoundedBox>
            ))}
            <RoundedBox args={[0.026, 0.009, 0.004]} radius={0.0015} smoothness={3} position={[0, 0, 0.002]}>
              <Worn kind="plastic" color="#1a1a1a" seed={`forkbase${k}`} roughness={0.4} />
            </RoundedBox>
          </group>
        ))}
        {/* Coiled cord from the mouthpiece end down into a grommet in the panel */}
        <mesh geometry={state.offHook ? coil.lifted : coil.rest}>
          <Worn kind="cable" color="#151515" seed="coil" repeat={[40, 1]} />
        </mesh>
        <mesh position={[COIL_END[0], COIL_END[1], 0.002]} rotation={[Math.PI / 2, 0, 0]}>
          <RCyl args={[0.0045, 0.0055, 0.004, 0.0014, 24]} />
          <Worn kind="rubber" color="#1b1b1b" seed="grommet" />
        </mesh>
        <group ref={handsetRef} position={[0, 0, 0.012]} onClick={onPart(active, () => onAction({ type: "hook" }))} {...hoverProps(active)}>
          <mesh geometry={handleGeo}>
            <Worn kind="plastic" color="#171717" seed="handset" roughness={0.24} repeat={[3, 1]} />
          </mesh>
          {/* Press-to-talk bar: rubber, set into the grip */}
          <RoundedBox args={[0.0075, 0.026, 0.004]} radius={0.0016} smoothness={3} position={[0, -0.006, 0.0078]}>
            <Worn kind="rubber" color="#262626" seed="ptt" />
          </RoundedBox>
          {/* Moulded maker's mark on the grip */}
          <mesh position={[0, 0.022, 0.0081]} rotation={[-0.12, 0, Math.PI / 2]}>
            <planeGeometry args={[0.024, 0.0065]} />
            <meshStandardMaterial map={mark.map} bumpMap={mark.bump} bumpScale={0.0008} roughness={0.3} transparent />
          </mesh>
          {(["ear", "mouth"] as const).map((kind) => {
            const k = kind === "ear" ? 1 : -1;
            return (
              <group key={kind} position={[0, k * HANDSET_END, 0.012]} rotation={[Math.PI / 2 + k * 0.5, 0, 0]}>
                <mesh geometry={cupGeo}>
                  <Worn kind="plastic" color="#171717" seed={`cup${kind}`} roughness={0.3} />
                </mesh>
                {/* Perforated grille at the bottom of the cup; ear and mouth cups lean towards each other */}
                <mesh position={[0, CUP_FLOOR + 0.0002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[CUP_INNER, 40]} />
                  <meshStandardMaterial
                    map={grilles[kind].map}
                    bumpMap={grilles[kind].bump}
                    bumpScale={0.0015}
                    roughness={0.45}
                  />
                </mesh>
              </group>
            );
          })}
        </group>
      </group>
    </group>
  );
}
