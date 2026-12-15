/**
 * Fallback channel when the direct link cannot be made (4G, phone hotspot, strict networks):
 * free public MQTT brokers over secure WebSocket (port 443-like, passes almost everywhere), no account.
 *
 * The Defuser publishes each snapshot (retained, so a late Expert gets the last one at once) on two
 * brokers; the Expert listens to both and keeps the newest (by `seq`). Only the timer, strikes and
 * solved modules travel this way: nothing personal. Anyone knowing the game code could read them.
 */
import type { MqttClient } from "mqtt";
import { normalizeCode } from "../core/seed";
import { parseMessage, type StateMessage } from "./protocol";

const BROKERS = ["wss://broker.hivemq.com:8884/mqtt", "wss://broker.emqx.io:8084/mqtt"];
const base = (code: string) => `section-d-bombe-coop/v1/${normalizeCode(code).replace(/[^A-Z0-9]/g, "")}`;
const topicFor = (code: string) => `${base(code)}/state`;
/** The Expert says "I am here" on this topic every 2 s, so the Defuser can show that it is listening. */
const presenceFor = (code: string) => `${base(code)}/expert`;
const loadMqtt = () => import("mqtt").then((m) => m.default ?? m);

async function connectAll(): Promise<MqttClient[]> {
  const mqtt = await loadMqtt();
  return BROKERS.map((url) => mqtt.connect(url, { reconnectPeriod: 3000, connectTimeout: 8000, clean: true }));
}

/** Defuser side: returns a publisher and a closer. */
export function openRelay(code: string, onExpert: () => void): { publish(m: StateMessage): void; close(): void } {
  let clients: MqttClient[] = [];
  let closed = false;
  const topic = topicFor(code);
  void connectAll().then((c) => {
    if (closed) return c.forEach((x) => x.end(true));
    clients = c;
    for (const client of c) {
      client.on("connect", () => client.subscribe(presenceFor(code), { qos: 0 }));
      client.on("message", () => onExpert());
    }
  });
  return {
    publish(m) {
      const payload = JSON.stringify(m);
      for (const c of clients) if (c.connected) c.publish(topic, payload, { qos: 0, retain: true });
    },
    close() {
      closed = true;
      clients.forEach((c) => c.end());
    },
  };
}

/** Expert side: calls `onState` for each snapshot received from any broker. Returns a closer. */
export function listenRelay(code: string, onState: (m: StateMessage) => void): () => void {
  let presence = 0;
  let clients: MqttClient[] = [];
  let closed = false;
  const topic = topicFor(code);
  void connectAll().then((c) => {
    if (closed) return c.forEach((x) => x.end(true));
    clients = c;
    presence = window.setInterval(() => {
      for (const x of c) if (x.connected) x.publish(presenceFor(code), "1", { qos: 0 });
    }, 2000);
    for (const client of c) {
      client.on("connect", () => client.subscribe(topic, { qos: 0 }));
      client.on("message", (_t, buf) => {
        try {
          const m = parseMessage(JSON.parse(buf.toString()));
          if (m?.t === "state") onState(m);
        } catch {
          /* ignore malformed payloads */
        }
      });
    }
  });
  return () => {
    closed = true;
    window.clearInterval(presence);
    clients.forEach((c) => c.end(true));
  };
}
