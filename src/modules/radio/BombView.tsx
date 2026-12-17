import { useEffect, useMemo, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { playKey, playRadioCall } from "../../audio/sfx";
import { Drums } from "../../three/Drums";
import { MONO_FONT, fitText, makeCanvasTexture, makeWornStencil } from "../../three/textures";
import { RCyl, Screw, Worn } from "../../three/wear";
import { ease, hoverProps, onPart, type BombViewProps } from "../view";
import { KEYS, secondsLeft, type RadioAction, type RadioState } from "./logic";

const SPEAKER: [number, number] = [-0.062, 0.062];
const SPEAKER_R = 0.04;
const METER: [number, number] = [0.058, 0.093];
const STRIP: [number, number] = [0.058, 0.054];
const COUNTER: [number, number] = [0.058, 0.013];
const KEY_W = 0.062;
const KEY_H = 0.034;
const keyPos = (i: number): [number, number] => [((i % 3) - 1) * 0.072, -0.036 - Math.floor(i / 3) * 0.05];

/** Perforated steel grille over a dark cloth: rows of holes, staggered. */
function grilleTexture() {
  return makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#3a3b38";
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 18; row++) {
      for (let col = 0; col < 18; col++) {
        const x = 10 + col * 14 + (row % 2) * 7;
        const y = 10 + row * 14;
        ctx.fillStyle = "#0c0c0b";
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.beginPath();
        ctx.arc(x - 0.8, y - 1.4, 4.2, Math.PI * 1.1, Math.PI * 1.7);
        ctx.fill();
      }
    }
  });
}

/**
 * Speaker fixing tab, along +x from just inside the ring to past the screw: two square corners at
 * the inner end, a half-round outer end centred on the screw.
 */
function speakerTab() {
  const r0 = SPEAKER_R - 0.002;
  const rs = SPEAKER_R + 0.009;
  const hw = 0.0055;
  const s = new THREE.Shape();
  s.moveTo(r0, -hw);
  s.lineTo(rs, -hw);
  s.absarc(rs, 0, hw, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(r0, hw);
  s.lineTo(r0, -hw);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.0008, bevelEnabled: true, bevelThickness: 0.0002, bevelSize: 0.0002, bevelSegments: 1, curveSegments: 16 });
  g.translate(0, 0, 0.0002);
  return g;
}

/** Signal meter face: cream card, arc scale 0-10, "SIGNAL". */
function meterTexture() {
  return makeCanvasTexture(360, 144, (ctx) => {
    ctx.fillStyle = "#e3dccb";
    ctx.fillRect(0, 0, 360, 144);
    const cx = 180;
    const cy = 150;
    ctx.strokeStyle = "#1c1a16";
    ctx.fillStyle = "#1c1a16";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 112, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (1.22 + (0.56 * i) / 10);
      const long = i % 5 === 0;
      ctx.lineWidth = long ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
      ctx.lineTo(cx + Math.cos(a) * (long ? 92 : 100), cy + Math.sin(a) * (long ? 92 : 100));
      ctx.stroke();
      if (long) {
        ctx.font = `bold 22px ${MONO_FONT}`;
        ctx.fillText(String(i), cx + Math.cos(a) * 128, cy + Math.sin(a) * 128 + 4);
      }
    }
    ctx.font = `bold 20px ${MONO_FONT}`;
    ctx.fillText("SIGNAL", cx, 112);
  });
}

/** Teleprinter strip: the challenge typed in the middle, perforation dots along the edge. */
const strips = new Map<string, THREE.CanvasTexture>();
function stripTexture(text: string) {
  let t = strips.get(text);
  if (!t) {
    t = makeCanvasTexture(512, 96, (ctx) => {
      ctx.fillStyle = "#ece5cf";
      ctx.fillRect(0, 0, 512, 96);
      ctx.fillStyle = "rgba(120,100,60,0.12)";
      for (let x = 0; x < 512; x += 3) ctx.fillRect(x, 0, 1, 96);
      ctx.fillStyle = "#b9b09a";
      for (let x = 12; x < 512; x += 22) {
        ctx.beginPath();
        ctx.arc(x, 12, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (text) {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `bold 58px ${MONO_FONT}`;
        // Uneven typebar ink
        ctx.fillStyle = "rgba(25,22,18,0.92)";
        ctx.fillText(text, 256, 58);
        ctx.fillStyle = "rgba(25,22,18,0.25)";
        ctx.fillText(text, 257, 59);
      }
    });
    strips.set(text, t);
  }
  return t;
}

/** Cream label set into a key: the answer word, or blank between calls. */
const labels = new Map<string, THREE.CanvasTexture>();
function keyLabel(word: string) {
  let t = labels.get(word);
  if (!t) {
    t = makeCanvasTexture(320, 112, (ctx) => {
      ctx.fillStyle = "#e6dfcc";
      ctx.fillRect(0, 0, 320, 112);
      ctx.strokeStyle = "rgba(60,50,35,0.35)";
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, 308, 100);
      if (word) {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        fitText(ctx, word, 284, 56, MONO_FONT);
        ctx.fillStyle = "#1d1a15";
        ctx.fillText(word, 160, 60);
      }
    });
    labels.set(word, t);
  }
  return t;
}

function smallLabel(text: string) {
  return makeCanvasTexture(256, 48, (ctx) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold 30px ${MONO_FONT}`;
    ctx.fillStyle = "#d8d2c2";
    ctx.fillText(text, 128, 26);
  });
}

/** Thin metal bezel around a rectangular window. */
function Bezel({ w, h, t = 0.004, seed }: { w: number; h: number; t?: number; seed: string }) {
  const mat = <Worn kind="metal" color="#2e2f2c" seed={seed} metalness={0.75} roughness={0.45} />;
  return (
    <>
      {[
        [0, (h + t) / 2, w + t * 2, t],
        [0, -(h + t) / 2, w + t * 2, t],
        [-(w + t) / 2, 0, t, h],
        [(w + t) / 2, 0, t, h],
      ].map(([x, y, bw, bh], i) => (
        <mesh key={i} position={[x!, y!, 0.003]} castShadow>
          <boxGeometry args={[bw!, bh!, 0.006]} />
          {mat}
        </mesh>
      ))}
    </>
  );
}

function SignalMeter({ calling }: { calling: boolean }) {
  const face = useMemo(meterTexture, []);
  const needle = useRef<THREE.Group>(null);
  const level = useRef(0);
  useFrame(({ clock }, dt) => {
    if (!needle.current) return;
    const t = clock.elapsedTime;
    // A live call makes the needle hover near the top, shivering with the carrier.
    const target = calling ? 0.78 + Math.sin(t * 7.3) * 0.05 + Math.sin(t * 17.1) * 0.03 : 0;
    level.current += (target - level.current) * ease(calling ? 5 : 3, dt);
    needle.current.rotation.z = (0.5 - level.current) * Math.PI * 0.56;
  });
  const W = 0.09;
  const H = 0.036;
  return (
    <group position={[METER[0], METER[1], 0]}>
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial map={face} roughness={0.85} />
      </mesh>
      {/* Needle pivots just below the face */}
      <group ref={needle} position={[0, -H / 2 - 0.0007, 0.0022]} rotation={[0, 0, Math.PI * 0.28]}>
        <mesh position={[0, 0.016, 0]}>
          <boxGeometry args={[0.0008, 0.032, 0.0006]} />
          <meshStandardMaterial color="#141311" roughness={0.6} />
        </mesh>
      </group>
      <Bezel w={W} h={H} seed="radio-meter" />
      <mesh position={[0, 0, 0.0055]}>
        <planeGeometry args={[W, H]} />
        <meshPhysicalMaterial transparent opacity={0.1} roughness={0.05} clearcoat={1} color="#e6eeec" depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Teleprinter: a slot in a small housing, the paper strip fed out when a call comes in. */
function Teleprinter({ text }: { text: string }) {
  const map = stripTexture(text);
  const paper = useRef<THREE.Mesh>(null);
  const feed = useRef(text ? 1 : 0);
  const shown = useRef(text);
  useFrame((_, dt) => {
    if (!paper.current) return;
    if (shown.current !== text) {
      shown.current = text;
      feed.current = 0.15; // new print: the strip starts short and feeds out
    }
    feed.current += (1 - feed.current) * ease(3.5, dt);
    paper.current.scale.y = feed.current;
    // Anchored at the top of the throat, the strip grows downward.
    paper.current.position.y = 0.011 - 0.01 * feed.current;
  });
  const W = 0.07;
  return (
    <group position={[STRIP[0], STRIP[1], 0]}>
      {/* Housing with a dark throat */}
      <RoundedBox args={[0.09, 0.03, 0.01]} radius={0.003} smoothness={3} position={[0, 0, 0.005]} castShadow>
        <Worn kind="metal" color="#34352f" seed="radio-tp" metalness={0.6} roughness={0.5} />
      </RoundedBox>
      <mesh position={[0, 0.0005, 0.0102]}>
        <planeGeometry args={[W + 0.004, 0.022]} />
        <meshStandardMaterial color="#0b0b0a" roughness={0.9} />
      </mesh>
      {/* Paper strip, unrolling downward out of the throat */}
      <mesh ref={paper} position={[0, 0, 0.0106]}>
        <planeGeometry args={[W, 0.02]} />
        <meshStandardMaterial map={map} roughness={0.95} />
      </mesh>
    </group>
  );
}

function Key({ i, word, active, onPress }: { i: number; word: string; active: boolean; onPress(): void }) {
  const ref = useRef<THREE.Group>(null);
  const pressedAt = useRef(-1);
  useFrame(({ clock }, dt) => {
    if (!ref.current) return;
    const down = pressedAt.current >= 0 && clock.elapsedTime - pressedAt.current < 0.14;
    const target = down ? -0.0045 : 0;
    ref.current.position.z += (target - ref.current.position.z) * ease(down ? 40 : 18, dt);
  });
  const [x, y] = keyPos(i);
  const map = keyLabel(word);
  return (
    <group position={[x, y, 0]}>
      {/* Recessed well the key sits in */}
      <mesh position={[0, 0, 0.0008]}>
        <planeGeometry args={[KEY_W + 0.006, KEY_H + 0.006]} />
        <meshStandardMaterial color="#0e0e0d" roughness={0.9} />
      </mesh>
      <group
        ref={ref}
        onClick={onPart(active, () => {
          pressedAt.current = clockNow();
          onPress();
        })}
        {...hoverProps(active)}
      >
        <RoundedBox args={[KEY_W, KEY_H, 0.012]} radius={0.004} smoothness={4} position={[0, 0, 0.006]} castShadow>
          <Worn kind="plastic" color="#2b2520" seed={`radio-key${i}`} roughness={0.45} />
        </RoundedBox>
        <mesh position={[0, 0, 0.0122]}>
          <planeGeometry args={[KEY_W * 0.86, KEY_H * 0.66]} />
          <meshStandardMaterial map={map} roughness={0.7} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      </group>
    </group>
  );
}

/** Shared clock for the key press animation (set by the first frame). */
let frameClock = 0;
const clockNow = () => frameClock;
function ClockSync() {
  useFrame(({ clock }) => {
    frameClock = clock.elapsedTime;
  });
  return null;
}

/** Call lamp: a small amber bulb under a cage, "APPEL" engraved beneath. */
function CallLamp({ calling }: { calling: boolean }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (!mat.current) return;
    // Blinks while a call waits for an answer.
    const on = calling && Math.floor(clock.elapsedTime * 2.5) % 2 === 0;
    mat.current.emissiveIntensity = on ? 2.4 : 0;
  });
  const label = useMemo(() => smallLabel("APPEL"), []);
  return (
    <group position={[SPEAKER[0] + 0.048, SPEAKER[1] - 0.05, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.003]}>
        <RCyl args={[0.0075, 0.0085, 0.006, 0.0015, 24]} />
        <Worn kind="metal" color="#8b877e" seed="radio-lampring" metalness={0.9} roughness={0.3} />
      </mesh>
      {/* Dome facing the player (a sphere's upper half points along +y, hence the turn) */}
      <mesh position={[0, 0, 0.0062]} rotation={[Math.PI / 2, 0, 0]}>
        <sphereGeometry args={[0.0058, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial ref={mat} color="#6b4a16" emissive="#ffb347" emissiveIntensity={0} roughness={0.25} transparent opacity={0.92} />
      </mesh>
      <mesh position={[0, -0.0125, 0.0004]}>
        <planeGeometry args={[0.03, 0.0056]} />
        <meshStandardMaterial map={label} transparent roughness={0.8} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
}

export function RadioBombView({ state, onAction, active }: BombViewProps<RadioState, RadioAction>) {
  const call = state.calls[state.call]!;
  const grille = useMemo(grilleTexture, []);
  const tabGeometry = useMemo(speakerTab, []);
  const stencil = useMemo(() => makeWornStencil("POSTE R-12", { width: 512, height: 96, color: "rgba(215,208,190,0.8)", seed: "radio" }), []);
  const delayLabel = useMemo(() => smallLabel("DÉLAI"), []);
  const seconds = secondsLeft(state);

  // Static and beeps when a call comes in.
  const prev = useRef(state.calling);
  useEffect(() => {
    if (state.calling && !prev.current) playRadioCall();
    prev.current = state.calling;
  }, [state.calling]);

  return (
    <group>
      <ClockSync />
      {/* Speaker: chrome ring, perforated grille, cloth behind */}
      <group position={[SPEAKER[0], SPEAKER[1], 0]}>
        <mesh position={[0, 0, 0.0015]}>
          <circleGeometry args={[SPEAKER_R, 48]} />
          <meshStandardMaterial map={grille} metalness={0.6} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.002]}>
          <torusGeometry args={[SPEAKER_R + 0.0015, 0.003, 12, 64]} />
          <Worn kind="brushed" color="#a9a69e" seed="radio-ring" metalness={0.9} roughness={0.3} />
        </mesh>
        {/* Fixing tabs: straight end tucked under the ring, rounded end around each screw */}
        {[0, 1, 2, 3].map((k) => (
          <mesh key={`tab${k}`} geometry={tabGeometry} rotation={[0, 0, Math.PI / 4 + (k * Math.PI) / 2]} castShadow receiveShadow>
            <Worn kind="brushed" color="#8f8c84" seed={`radio-tab${k}`} metalness={0.85} roughness={0.35} />
          </mesh>
        ))}
        {[0, 1, 2, 3].map((k) => {
          const a = Math.PI / 4 + (k * Math.PI) / 2;
          return <Screw key={k} position={[Math.cos(a) * (SPEAKER_R + 0.009), Math.sin(a) * (SPEAKER_R + 0.009), 0.001]} size={0.007} />;
        })}
      </group>
      <CallLamp calling={state.calling} />
      <mesh position={[SPEAKER[0] - 0.012, SPEAKER[1] - 0.05, 0.0004]}>
        <planeGeometry args={[0.05, 0.0095]} />
        <meshStandardMaterial map={stencil} transparent roughness={0.8} polygonOffset polygonOffsetFactor={-2} />
      </mesh>

      <SignalMeter calling={state.calling} />
      <Teleprinter text={state.calling ? call.challenge : ""} />
      <Drums value={String(seconds).padStart(2, "0")} position={[COUNTER[0], COUNTER[1], 0]} h={0.0135} label={delayLabel} />

      {Array.from({ length: KEYS }, (_, i) => (
        <Key
          key={i}
          i={i}
          word={state.calling ? call.keys[i]! : ""}
          active={active}
          onPress={() => {
            playKey();
            onAction({ type: "key", key: i });
          }}
        />
      ))}
    </group>
  );
}
