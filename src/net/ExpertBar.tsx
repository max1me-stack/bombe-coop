import { useEffect, useRef, useState } from "react";
import { formatTime } from "../core/game";
import { LinkBadge } from "./LinkBadge";
import { joinGame, type LinkState } from "./peer";
import { expertTimeLeft, isNewer, type StateMessage } from "./protocol";

const END_TEXT: Partial<Record<StateMessage["status"], string>> = {
  waiting: "En attente du lancement",
  defused: "✓ DÉSAMORCÉE",
  exploded: "✕ EXPLOSION",
  aborted: "Partie abandonnée par le Démineur",
};

/**
 * Bar pinned at the top of the manual: the Defuser's timer, strikes and solved modules, live.
 * The manual works the same without it (players can still read the timer aloud).
 */
export function ExpertBar({ code }: { code: string }) {
  const [link, setLink] = useState<LinkState>({ kind: "opening" });
  const [state, setState] = useState<StateMessage | null>(null);
  const received = useRef(0);
  const latest = useRef<StateMessage | null>(null);
  /** Lowest time shown in this run: a running bomb timer never goes back up on screen. */
  const shownMin = useRef(Infinity);
  const rtt = useRef<number | null>(null);
  const timerEl = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    setState(null);
    latest.current = null;
    return joinGame(code, {
      onLink: setLink,
      onState: (m, at) => {
        // The same snapshot often arrives twice (direct link and relay): only the first copy counts,
        // otherwise its later arrival time would push the timer back up.
        if (!isNewer(latest.current, m)) return;
        latest.current = m;
        received.current = at;
        setState(m);
      },
      onRtt: (ms) => (rtt.current = ms),
    });
  }, [code]);

  // The timer digits run on their own between two snapshots (written directly, no re-render per frame).
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      if (!timerEl.current || !state) return;
      let t = expertTimeLeft(state, performance.now() - received.current, rtt.current);
      if (state.status === "running") t = shownMin.current = Math.min(shownMin.current, t);
      else shownMin.current = Infinity;
      timerEl.current.textContent = formatTime(t);
    };
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    draw(); // at once: animation frames pause while the tab is in the background
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [state]);

  const strikes = state ? Array.from({ length: state.maxStrikes }, (_, i) => (i < state.strikes ? "✕" : "○")).join(" ") : "";
  return (
    <div className={`expert-bar status-${state?.status ?? "none"}`}>
      <span className="eb-timer" ref={timerEl} aria-label="Minuteur de la bombe">
        --:--
      </span>
      {state && (
        <>
          <span className="eb-item" aria-label={`Erreurs : ${state.strikes} sur ${state.maxStrikes}`}>
            Erreurs {strikes}
            {state.speed > 1 && <em> · minuteur ×{String(state.speed).replace(".", ",")}</em>}
          </span>
          <span className="eb-item">
            Modules {state.solved}/{state.total} ✓
          </span>
          {END_TEXT[state.status] && <strong className="eb-end">{END_TEXT[state.status]}</strong>}
        </>
      )}
      <span className="eb-link">
        {state && state.status !== "running" && state.status !== "waiting" && link.kind !== "connected" ? (
          <span className="link-badge">○ Partie terminée : « Changer de code » pour la suivante</span>
        ) : (
          <LinkBadge state={link} role="expert" />
        )}
      </span>
    </div>
  );
}
