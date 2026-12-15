/**
 * Messages exchanged between the Defuser and the Expert over the peer-to-peer link.
 * Pure (no PeerJS, no DOM) so it can be tested.
 *
 * The Defuser is the only source of truth: it sends a full snapshot on every change and once a
 * second. Between two snapshots the Expert runs the timer on its own at the announced speed.
 */
import { timerSpeed, type GameState } from "../core/game";
import { normalizeCode } from "../core/seed";

export const PROTOCOL_VERSION = 1;
/** Public id of the Defuser on the PeerJS broker = prefix + game code. */
const PEER_PREFIX = "section-d-bombe-coop-v1-";

/** "waiting": code shown, countdown not started yet. "aborted": the Defuser left the game. */
export type LinkStatus = "waiting" | "running" | "defused" | "exploded" | "aborted";

export interface StateMessage {
  t: "state";
  v: number;
  code: string;
  seq: number;
  timeLeftMs: number;
  speed: number;
  strikes: number;
  maxStrikes: number;
  solved: number;
  total: number;
  status: LinkStatus;
}
export interface PingMessage {
  t: "ping";
  at: number;
}
export interface PongMessage {
  t: "pong";
  at: number;
}
export type Message = StateMessage | PingMessage | PongMessage;

export function peerIdFor(code: string): string {
  return PEER_PREFIX + normalizeCode(code).replace(/[^A-Z0-9]/g, "").toLowerCase();
}

/** Snapshot of a running (or finished) game. */
export function snapshotOf(code: string, game: GameState, seq: number, started: boolean): StateMessage {
  return {
    t: "state",
    v: PROTOCOL_VERSION,
    code,
    seq,
    timeLeftMs: game.timeLeftMs,
    speed: timerSpeed(game.strikes),
    strikes: game.strikes,
    maxStrikes: game.maxStrikes,
    solved: game.solved.size,
    total: game.modulesTotal,
    status: !started && game.status === "running" ? "waiting" : game.status,
  };
}

/** Snapshot sent before the countdown starts (setup screen) or after the Defuser left. */
export function idleSnapshot(code: string, seq: number, d: { timeSeconds: number; maxStrikes: number; modules: number }, status: "waiting" | "aborted"): StateMessage {
  return { t: "state", v: PROTOCOL_VERSION, code, seq, timeLeftMs: d.timeSeconds * 1000, speed: 1, strikes: 0, maxStrikes: d.maxStrikes, solved: 0, total: d.modules, status };
}

/** Validates anything received from the network. Returns null for unknown or malformed data. */
export function parseMessage(data: unknown): Message | null {
  if (!data || typeof data !== "object") return null;
  const m = data as Record<string, unknown>;
  const num = (k: string) => typeof m[k] === "number" && Number.isFinite(m[k]);
  if ((m.t === "ping" || m.t === "pong") && num("at")) return { t: m.t, at: m.at as number };
  if (m.t !== "state" || m.v !== PROTOCOL_VERSION || typeof m.code !== "string") return null;
  if (!["seq", "timeLeftMs", "speed", "strikes", "maxStrikes", "solved", "total"].every(num)) return null;
  if (!["waiting", "running", "defused", "exploded", "aborted"].includes(m.status as string)) return null;
  return m as unknown as StateMessage;
}

/**
 * Timer shown by the Expert: the last snapshot, run forward at its speed for the time elapsed since
 * it arrived plus half the round trip (the time it spent on the way).
 */
export function expertTimeLeft(s: StateMessage, msSinceReceived: number, rttMs: number | null): number {
  if (s.status !== "running") return s.timeLeftMs;
  return Math.max(0, s.timeLeftMs - (msSinceReceived + (rttMs ?? 0) / 2) * s.speed);
}

/** Keeps only snapshots newer than the current one (messages can cross after a reconnection). */
export function isNewer(current: StateMessage | null, next: StateMessage): boolean {
  return !current || current.code !== next.code || next.seq > current.seq;
}
