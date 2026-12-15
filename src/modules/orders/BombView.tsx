import { useEffect, useMemo, useRef, useState } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { playPaper, playStamp, playToggle } from "../../audio/sfx";
import { MONO_FONT, makeCanvasTexture } from "../../three/textures";
import { RCyl, Screw, Worn } from "../../three/wear";
import { ease, frameStep, hoverProps, onPart, type BombViewProps } from "../view";
import { MONTHS, type Order, type OrdersAction, type OrdersState, type Verdict } from "./logic";

const SHEET = { x: -0.037, y: -0.01, w: 0.15, h: 0.18 };
const SLOT_Y = SHEET.y + SHEET.h / 2;
const STAMP_X = 0.079;
const STAMP_Y: Record<Verdict, number> = { approve: 0.045, reject: -0.045 };
const WORD: Record<Verdict, string> = { approve: "APPROUVÉ", reject: "REJETÉ" };

/** Deterministic little hash, for the hand-written signature's shape (purely decorative). */
function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, n: number, r: number) {
  ctx.beginPath();
  for (let k = 0; k < n * 2; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / n;
    const rr = k % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/** The typed order, with its round seal, and the stamp imprint once stamped. */
function sheetTexture(o: Order, imprint: Verdict | null, destroyed: boolean) {
  const W = 600;
  const H = 720;
  return makeCanvasTexture(W, H, (ctx) => {
    ctx.fillStyle = "#e8dfc4";
    ctx.fillRect(0, 0, W, H);
    // Yellowing towards the edges
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(140,105,50,0.25)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const ink = "rgba(24,22,20,0.92)";
    ctx.fillStyle = ink;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "center";
    ctx.font = `bold 30px ${MONO_FONT}`;
    ctx.fillText("SECTION D", W / 2, 58);
    ctx.font = `bold 34px ${MONO_FONT}`;
    ctx.fillText("ORDRE DE MISSION", W / 2, 100);
    ctx.fillRect(60, 116, W - 120, 3);

    ctx.textAlign = "left";
    const line = (label: string, value: string, y: number) => {
      ctx.font = `26px ${MONO_FONT}`;
      ctx.fillText(label, 40, y);
      ctx.font = `bold 32px ${MONO_FONT}`;
      ctx.fillText(value, 40, y + 38);
    };
    line("Unité émettrice :", o.unit, 170);
    line("Date :", `${o.day} ${MONTHS[o.month]} 1974`, 270);
    line("Charge visée, matricule :", o.matricule, 370);
    ctx.font = `24px ${MONO_FONT}`;
    ctx.fillText("Le désarmement de la charge", 40, 480);
    ctx.fillText("est ordonné sans délai.", 40, 512);
    ctx.font = `26px ${MONO_FONT}`;
    ctx.fillText(`Le ${o.signer.grade}`, 40, 580);
    ctx.font = `bold 32px ${MONO_FONT}`;
    ctx.fillText(o.signer.name, 40, 618);
    // Signature scribble (decorative)
    const h = hash(o.signer.name);
    ctx.strokeStyle = "rgba(30,40,80,0.8)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let k = 0; k <= 24; k++) {
      const x = 60 + k * 9;
      const y = 676 + Math.sin(k * (0.9 + (h % 7) / 10) + (h % 13)) * (10 + (h % 5) * 2);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Round seal with an N-pointed star
    const cx = 470;
    const cy = 620;
    ctx.strokeStyle = "rgba(40,45,90,0.85)";
    ctx.fillStyle = "rgba(40,45,90,0.85)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 68, 0, Math.PI * 2);
    ctx.stroke();
    drawStar(ctx, cx, cy, o.star, 56);

    if (imprint) {
      ctx.save();
      ctx.translate(W / 2, 470);
      ctx.rotate(-0.18);
      ctx.strokeStyle = ctx.fillStyle = "rgba(20,30,70,0.82)";
      ctx.lineWidth = 7;
      ctx.strokeRect(-200, -52, 400, 104);
      ctx.font = `bold 66px ${MONO_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(WORD[imprint], 0, 4);
      ctx.restore();
    }
    if (destroyed) {
      // Torn and crossed out: a wrong stamp voids the sheet.
      ctx.strokeStyle = "rgba(20,18,16,0.9)";
      ctx.lineWidth = 12;
      ctx.setLineDash([30, 16]);
      ctx.beginPath();
      ctx.moveTo(30, 30);
      ctx.lineTo(W - 30, H - 30);
      ctx.moveTo(W - 30, 30);
      ctx.lineTo(30, H - 30);
      ctx.stroke();
    }
  });
}

/** Rubber face of a stamp: the word in mirror, as it is cut in the rubber. */
function rubberTexture(word: string) {
  return makeCanvasTexture(256, 96, (ctx) => {
    ctx.fillStyle = "#2a2826";
    ctx.fillRect(0, 0, 256, 96);
    ctx.translate(256, 0);
    ctx.scale(-1, 1);
    ctx.fillStyle = "#5a5651";
    ctx.font = `bold 40px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(word, 128, 50);
  });
}

function labelTexture(word: string) {
  return makeCanvasTexture(256, 64, (ctx) => {
    ctx.fillStyle = "#e9e1c9";
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = "#2a251d";
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, 250, 58);
    ctx.fillStyle = "#1c1a16";
    ctx.font = `bold 38px ${MONO_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(word, 128, 34);
  });
}

/** Varnished wood grain for the stamp handles (drawn, no texture file). */
let woodTex: THREE.CanvasTexture | null = null;
function wood() {
  return (woodTex ??= makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#7a5232";
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 2) {
      const v = Math.sin(x * 0.11) * 0.5 + Math.sin(x * 0.037 + 1.3) * 0.5;
      ctx.fillStyle = `rgba(${v > 0 ? "60,35,18" : "160,115,70"},${Math.abs(v) * 0.35})`;
      ctx.fillRect(x, 0, 2, 256);
    }
  }));
}
function Wood({ shade = "#ffffff" }: { shade?: string }) {
  return <meshStandardMaterial map={wood()} color={shade} roughness={0.45} />;
}

interface StampMove {
  verdict: Verdict;
  t: number;
  fired: boolean;
}

function Stamp({ verdict, held, move, active, onPick }: { verdict: Verdict; held: boolean; move: React.RefObject<StampMove | null>; active: boolean; onPick(): void }) {
  const rubber = useMemo(() => rubberTexture(WORD[verdict]), [verdict]);
  const label = useMemo(() => labelTexture(WORD[verdict]), [verdict]);
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const grp = g.current;
    if (!grp) return;
    // In hand: lifted off its rest and pulled towards the sheet.
    const home = held ? new THREE.Vector3(STAMP_X - 0.014, STAMP_Y[verdict] + 0.008, 0.035) : new THREE.Vector3(STAMP_X, STAMP_Y[verdict], 0);
    const m = move.current;
    let target = home;
    if (m && m.verdict === verdict) {
      // Out to the sheet (0 → 0.18 s), down on it, back home (→ 0.45 s).
      const onSheet = new THREE.Vector3(SHEET.x, SHEET.y - 0.02, 0.012);
      target = m.t < 0.2 ? onSheet.clone().setZ(m.t < 0.12 ? 0.05 : 0.012) : home;
      grp.position.lerp(target, ease(m.t < 0.2 ? 40 : 14, frameStep(dt)));
      return;
    }
    grp.position.lerp(target, ease(18, frameStep(dt)));
  });
  return (
    <group ref={g} position={[STAMP_X, STAMP_Y[verdict], 0]} onClick={onPart(active, onPick)} {...hoverProps(active)}>
      {/* Rubber block on a wooden mount, handle pointing out of the module */}
      <mesh position={[0, 0, 0.003]}>
        <boxGeometry args={[0.064, 0.022, 0.004]} />
        <meshStandardMaterial attach="material-0" color="#2a2826" roughness={0.9} />
        <meshStandardMaterial attach="material-1" color="#2a2826" roughness={0.9} />
        <meshStandardMaterial attach="material-2" color="#2a2826" roughness={0.9} />
        <meshStandardMaterial attach="material-3" color="#2a2826" roughness={0.9} />
        <meshStandardMaterial attach="material-4" color="#2a2826" roughness={0.9} />
        <meshStandardMaterial attach="material-5" map={rubber} roughness={0.9} />
      </mesh>
      <RoundedBox args={[0.068, 0.026, 0.01]} radius={0.002} smoothness={2} position={[0, 0, 0.01]}>
        <Wood />
      </RoundedBox>
      <mesh position={[-0.008, 0, 0.0151]}>
        <planeGeometry args={[0.046, 0.0115]} />
        <meshStandardMaterial map={label} roughness={0.8} />
      </mesh>
      <mesh position={[0.025, 0, 0.024]} rotation={[Math.PI / 2, 0, 0]}>
        <RCyl args={[0.006, 0.0075, 0.02, 0.002, 20]} />
        <Wood shade="#d9cfc4" />
      </mesh>
      <mesh position={[0.025, 0, 0.037]}>
        <sphereGeometry args={[0.0085, 20, 14]} />
        <Wood shade="#d9cfc4" />
      </mesh>
    </group>
  );
}

export function OrdersBombView({ state, onAction, active }: BombViewProps<OrdersState, OrdersAction>) {
  const order = state.sheets[state.current]![state.copy]!;
  const imprint = state.solved ? (state.stamped.at(-1) ?? null) : null;
  const tex = useMemo(() => sheetTexture(order, imprint, false), [order, imprint]);
  const [held, setHeld] = useState<Verdict | null>(null);
  const [close, setClose] = useState(false);
  const move = useRef<StampMove | null>(null);

  // The sheet just stamped slides away (a voided one is crossed out); the next one comes out of the slot.
  const [leaving, setLeaving] = useState<{ tex: THREE.CanvasTexture; key: number } | null>(null);
  const leavingRef = useRef<THREE.Mesh>(null);
  const leaveT = useRef(0);
  const sheet = useRef<THREE.Group>(null);
  const emerge = useRef(1);
  const stampedWith = useRef<Verdict | null>(null);
  const last = useRef({ order, current: state.current });
  useEffect(() => {
    const p = last.current;
    if (p.order === order) return;
    if (stampedWith.current) {
      setLeaving((l) => ({ tex: sheetTexture(p.order, stampedWith.current!, p.current === state.current), key: (l?.key ?? 0) + 1 }));
      leaveT.current = 0;
      emerge.current = 0;
      playPaper();
    }
    stampedWith.current = null;
    last.current = { order, current: state.current };
  }, [order, state.current]);

  useFrame((_, dt) => {
    const step = frameStep(dt);
    const m = move.current;
    if (m) {
      m.t += step;
      if (!m.fired && m.t >= 0.15) {
        m.fired = true;
        playStamp();
        stampedWith.current = m.verdict;
        onAction({ type: "stamp", verdict: m.verdict });
      }
      if (m.t > 0.5) move.current = null;
    }
    emerge.current = Math.min(1, emerge.current + step * 2.2);
    const s = sheet.current;
    if (s) {
      // Close-up: the sheet comes forward and grows, to be read. The group is hung from the slot.
      const z = close ? 0.06 : 0.0015;
      const k = close ? 1.45 : 1;
      s.position.x += (SHEET.x + (close ? 0.025 : 0) - s.position.x) * ease(14, step);
      s.position.y += (SLOT_Y + (close ? 0.02 : 0) - s.position.y) * ease(14, step);
      s.position.z += (z - s.position.z) * ease(14, step);
      const sc = s.scale.x + (k - s.scale.x) * ease(14, step);
      s.scale.set(sc, sc * (1 - Math.pow(1 - emerge.current, 3)), sc);
    }
    const l = leavingRef.current;
    if (l && leaving) {
      leaveT.current += step;
      l.position.x = SHEET.x - leaveT.current * 0.6;
      l.position.z = 0.004 + leaveT.current * 0.05;
      l.rotation.z = leaveT.current * 0.8;
      if (leaveT.current > 0.5) setLeaving(null);
    }
  });

  const clickSheet = () => {
    if (state.solved || move.current) return;
    if (held) {
      setClose(false);
      move.current = { verdict: held, t: 0, fired: false };
      setHeld(null);
      return;
    }
    setClose((c) => !c);
  };

  return (
    <group>
      {/* Slot the orders come out of */}
      <RoundedBox args={[SHEET.w + 0.024, 0.016, 0.012]} radius={0.003} smoothness={2} position={[SHEET.x, SLOT_Y + 0.006, 0.006]}>
        <Worn kind="metal" color="#2c2e30" seed="orderslot" />
      </RoundedBox>
      <mesh position={[SHEET.x, SLOT_Y + 0.006, 0.0121]}>
        <planeGeometry args={[SHEET.w + 0.004, 0.003]} />
        <meshStandardMaterial color="#050505" roughness={1} />
      </mesh>
      {[-1, 1].map((sx) => (
        <Screw key={sx} position={[SHEET.x + sx * (SHEET.w / 2 + 0.006), SLOT_Y + 0.006, 0.0125]} size={0.004} />
      ))}

      {/* Current sheet, hung from the slot (it unrolls downwards when it comes out) */}
      <group ref={sheet} position={[SHEET.x, SLOT_Y, 0.0015]}>
        <mesh position={[0, -SHEET.h / 2, 0]} onClick={onPart(active, clickSheet)} {...hoverProps(active)}>
          <planeGeometry args={[SHEET.w, SHEET.h]} />
          <meshStandardMaterial map={tex} roughness={0.92} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {leaving && (
        <mesh key={leaving.key} ref={leavingRef} position={[SHEET.x, SHEET.y, 0.004]}>
          <planeGeometry args={[SHEET.w, SHEET.h]} />
          <meshStandardMaterial map={leaving.tex} roughness={0.92} />
        </mesh>
      )}

      {(["approve", "reject"] as const).map((v) => (
        <Stamp
          key={v}
          verdict={v}
          held={held === v}
          move={move}
          active={active && !state.solved}
          onPick={() => {
            if (move.current) return;
            playToggle();
            setHeld((h) => (h === v ? null : v));
          }}
        />
      ))}
    </group>
  );
}
