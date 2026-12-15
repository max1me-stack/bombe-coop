import type { LinkState } from "./peer";

/** Link state as symbol + text (never colour alone). */
export function linkLabel(s: LinkState, role: "defuser" | "expert"): { symbol: string; text: string } {
  switch (s.kind) {
    case "opening":
      return { symbol: "○", text: "Ouverture de la ligne…" };
    case "waiting":
      return role === "defuser"
        ? { symbol: "○", text: "En attente de l'Expert" }
        : { symbol: "○", text: "Démineur introuvable : vérifie le code (nouvel essai…)" };
    case "connected":
      return { symbol: "●", text: `${role === "defuser" ? "Expert connecté" : "Liaison établie"}${s.relayed ? " (par relais)" : ""}` };
    case "lost":
      return { symbol: "◌", text: "Liaison coupée, reconnexion…" };
    case "blocked":
      return { symbol: "✕", text: "Liaison impossible : vos réseaux ne se voient pas (il faut un relais)" };
    case "busy":
      return { symbol: "✕", text: "Ce code est déjà ouvert dans un autre onglet" };
    case "offline":
      return { symbol: "✕", text: "Serveur de liaison injoignable, nouvel essai…" };
  }
}

export function LinkBadge({ state, role }: { state: LinkState; role: "defuser" | "expert" }) {
  const { symbol, text } = linkLabel(state, role);
  return (
    <span className={`link-badge link-${state.kind}`} role="status">
      {symbol} {text}
    </span>
  );
}
