/**
 * Peer-to-peer link between the Defuser and the Expert, over PeerJS (free public broker, no account).
 * The broker only introduces the two browsers; then they talk directly (WebRTC).
 *
 * The link never blocks the game: without it, both players can still play by voice as before.
 */
import type { DataConnection, Peer as PeerT, PeerOptions } from "peerjs";
import { parseMessage, peerIdFor, type StateMessage } from "./protocol";
import { listenRelay, openRelay } from "./relay";

/** What the UI shows about the link. Always rendered with a symbol and text, never colour alone. */
export type LinkState =
  | { kind: "opening" }
  | { kind: "waiting" } // Defuser: line open, no Expert yet. Expert: Defuser not found yet.
  | { kind: "connected"; relayed: boolean }
  | { kind: "lost" } // connection dropped, retrying
  | { kind: "blocked" } // networks cannot see each other without a TURN relay
  | { kind: "busy" } // Defuser: this code is already open elsewhere
  | { kind: "offline" }; // broker unreachable, retrying

const HEARTBEAT_MS = 1000;
const RETRY_MS = 3000;
const CONNECT_TIMEOUT_MS = 20000;
/** The relay counts as up while its snapshots (sent every second) are less than this apart. */
const RELAY_STALE_MS = 4000;

/**
 * STUN only by default: enough between two ordinary home connections. A TURN relay can be added from
 * the address, on both sides: `?turn=turn:host:port,user,password` (`&relais=1` forces it, for testing).
 */
function peerOptions(): PeerOptions {
  const params = new URLSearchParams(location.search);
  const iceServers: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
  const turn = params.get("turn");
  if (turn) {
    const [urls, username, credential] = turn.split(",");
    if (urls) iceServers.push({ urls, username, credential });
  }
  return { config: { iceServers, ...(params.get("relais") === "1" ? { iceTransportPolicy: "relay" as const } : {}) } };
}

const loadPeer = () => import("peerjs").then((m) => m.Peer);

async function isRelayed(conn: DataConnection): Promise<boolean> {
  try {
    const stats = await conn.peerConnection.getStats();
    let pair: { localCandidateId?: string; remoteCandidateId?: string } | undefined;
    stats.forEach((r: { type: string; selectedCandidatePairId?: string }) => {
      if (r.type === "transport" && r.selectedCandidatePairId) pair = stats.get(r.selectedCandidatePairId);
    });
    if (!pair) return false;
    const local = pair.localCandidateId ? stats.get(pair.localCandidateId) : undefined;
    const remote = pair.remoteCandidateId ? stats.get(pair.remoteCandidateId) : undefined;
    return local?.candidateType === "relay" || remote?.candidateType === "relay";
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- Defuser

/**
 * The Defuser's line. One per tab, kept from the setup screen to the end screen, so the Expert can
 * connect before the countdown starts and stays connected until the report.
 */
class DefuserLine {
  private peer: PeerT | null = null;
  private code: string | null = null;
  private conns = new Set<DataConnection>();
  /** Builds the current snapshot; called on every send and every heartbeat so the time is fresh. */
  private source: ((seq: number) => StateMessage) | null = null;
  // Starts from the clock so a reloaded Defuser page never sends numbers the Expert finds "older".
  private seq = Date.now();
  private gen = 0;
  private relay: ReturnType<typeof openRelay> | null = null;
  /** Last time the Expert said "here" through the relay. */
  private expertAt = -Infinity;

  /** With no direct link, an Expert heard through the relay still counts as connected. */
  private showRelay(): void {
    const viaRelay = performance.now() - this.expertAt < RELAY_STALE_MS;
    if (this.state.kind === "connected" && !this.state.relayed) return; // direct link wins
    if (viaRelay && this.state.kind !== "connected") this.setState({ kind: "connected", relayed: true });
    else if (!viaRelay && this.state.kind === "connected") this.setState({ kind: "waiting" });
  }
  private heartbeat = 0;
  private listeners = new Set<(s: LinkState) => void>();
  state: LinkState = { kind: "opening" };

  /** Opens the line for this code (closing the previous one if the code changed). */
  open(code: string): void {
    if (this.code === code) return; // already open (or opening) for this code
    this.close();
    this.code = code;
    const gen = ++this.gen;
    this.setState({ kind: "opening" });
    this.heartbeat = window.setInterval(() => {
      this.flush();
      this.showRelay();
    }, HEARTBEAT_MS);
    this.relay = openRelay(code, () => {
      this.expertAt = performance.now();
      this.showRelay();
    });
    void loadPeer().then((Peer) => this.create(Peer, code, gen, 0));
  }

  private create(Peer: typeof PeerT, code: string, gen: number, attempt: number): void {
    if (gen !== this.gen) return; // closed or changed meanwhile
    {
      const peer = new Peer(peerIdFor(code), peerOptions());
      this.peer = peer;
      peer.on("open", () => this.setState(this.conns.size ? this.state : { kind: "waiting" }));
      peer.on("connection", (conn) => {
        conn.on("open", async () => {
          this.conns.add(conn);
          if (this.source) conn.send(this.source(++this.seq));
          this.setState({ kind: "connected", relayed: await isRelayed(conn) });
        });
        conn.on("data", (d) => {
          const m = parseMessage(d);
          if (m?.t === "ping") conn.send({ t: "pong", at: m.at });
        });
        conn.on("close", () => {
          this.conns.delete(conn);
          if (!this.conns.size && this.peer === peer) this.setState({ kind: "waiting" });
        });
      });
      peer.on("disconnected", () => setTimeout(() => !peer.destroyed && peer.reconnect(), RETRY_MS));
      peer.on("error", (e) => {
        if (e.type === "unavailable-id") {
          // The broker may still hold the id of a line closed a moment ago: try again a few times
          // before concluding that another tab really has this code open.
          peer.destroy();
          if (attempt >= 4) this.setState({ kind: "busy" });
          window.setTimeout(() => this.create(Peer, code, gen, attempt + 1), RETRY_MS);
        }
        else if (e.type === "network" || e.type === "server-error" || e.type === "socket-error") this.setState({ kind: "offline" });
      });
    }
  }

  /** Sets what to send from now on, and sends it at once. */
  send(source: (seq: number) => StateMessage): void {
    this.source = source;
    this.flush();
  }

  private flush(): void {
    if (!this.source) return;
    const m = this.source(++this.seq);
    for (const c of this.conns) if (c.open) c.send(m);
    this.relay?.publish(m); // fallback channel, always fed: the Expert uses it only if the direct link fails
  }

  /** Closes the line, after a short grace so a last message (end, abandon) gets through. */
  close(graceMs = 0): void {
    const peer = this.peer;
    this.gen++;
    window.clearInterval(this.heartbeat);
    this.peer = null;
    this.code = null;
    this.conns.clear();
    this.source = null;
    const relay = this.relay;
    this.relay = null;
    if (graceMs > 0) window.setTimeout(() => relay?.close(), graceMs);
    else relay?.close();
    if (graceMs > 0) window.setTimeout(() => peer?.destroy(), graceMs);
    else peer?.destroy();
  }

  subscribe(fn: (s: LinkState) => void): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  private setState(s: LinkState): void {
    this.state = s;
    for (const fn of this.listeners) fn(s);
  }
}

export const defuserLine = new DefuserLine();

// ---------------------------------------------------------------- Expert

export interface ExpertCallbacks {
  onLink(s: LinkState): void;
  onState(s: StateMessage, receivedAt: number): void;
  onRtt(ms: number): void;
}

/** Connects to the Defuser of this code and keeps trying until `stop()` is called. */
export function joinGame(code: string, rawCb: ExpertCallbacks): () => void {
  let stopped = false;
  let peer: PeerT | null = null;
  let conn: DataConnection | null = null;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!stopped) fn();
    }, ms);
    timers.add(id);
    return id;
  };

  // Two channels: the direct link (PeerJS) and the relay (MQTT). The bar shows the direct link when
  // it is up, otherwise "connected by relay" while relay snapshots keep coming (less than 4 s apart).
  let direct: LinkState = { kind: "opening" };
  let relayAt = -Infinity;
  let shown = "";
  const showLink = () => {
    const viaRelay = performance.now() - relayAt < RELAY_STALE_MS;
    const s: LinkState = direct.kind === "connected" || !viaRelay ? direct : { kind: "connected", relayed: true };
    const key = JSON.stringify(s);
    if (key !== shown) {
      shown = key;
      rawCb.onLink(s);
    }
  };
  const linkTimer = window.setInterval(showLink, 1000);
  const cb: ExpertCallbacks = {
    onLink: (s) => {
      direct = s;
      showLink();
    },
    onState: rawCb.onState,
    onRtt: rawCb.onRtt,
  };
  const stopRelay = listenRelay(code, (m) => {
    relayAt = performance.now();
    rawCb.onState(m, relayAt);
    showLink();
  });

  const call = () => {
    if (!peer || peer.destroyed || stopped) return;
    const c = peer.connect(peerIdFor(code), { reliable: true });
    conn = c;
    const stuck = later(() => !c.open && c === conn && cb.onLink({ kind: "blocked" }), CONNECT_TIMEOUT_MS);
    let ping = 0;
    c.on("open", async () => {
      window.clearTimeout(stuck);
      cb.onLink({ kind: "connected", relayed: await isRelayed(c) });
      ping = window.setInterval(() => c.open && c.send({ t: "ping", at: performance.now() }), 2000);
    });
    c.on("data", (d) => {
      const m = parseMessage(d);
      if (m?.t === "pong") cb.onRtt(performance.now() - m.at);
      else if (m?.t === "state") cb.onState(m, performance.now());
    });
    c.on("close", () => {
      window.clearInterval(ping);
      if (c !== conn || stopped) return;
      cb.onLink({ kind: "lost" });
      later(call, RETRY_MS);
    });
  };

  cb.onLink({ kind: "opening" });
  void loadPeer().then((Peer) => {
    if (stopped) return;
    peer = new Peer(peerOptions());
    peer.on("open", call);
    peer.on("disconnected", () => later(() => peer && !peer.destroyed && peer.reconnect(), RETRY_MS));
    peer.on("error", (e) => {
      if (e.type === "peer-unavailable") {
        conn = null; // its "close" must not schedule a second call
        cb.onLink({ kind: "waiting" });
        later(call, RETRY_MS);
      } else if (e.type === "network" || e.type === "server-error" || e.type === "socket-error") cb.onLink({ kind: "offline" });
    });
  });

  return () => {
    stopped = true;
    for (const id of timers) window.clearTimeout(id);
    window.clearInterval(linkTimer);
    stopRelay();
    peer?.destroy();
  };
}
