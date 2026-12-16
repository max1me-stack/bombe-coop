import type { ManualViewProps } from "../view";
import { RELAYS, type RelaysRules } from "./logic";

const pos = (i: number) => ({ x: 60 + (i % 3) * 110, y: 50 + Math.floor(i / 3) * 110 });
const R = 17;

/** Secret wiring diagram: an arrow from relay i to relay j means pressing i also flips j. */
function WiringDiagram({ links }: { links: number[][] }) {
  return (
    <svg viewBox="0 0 340 330" className="wiring" role="img" aria-label="Schéma de câblage du banc de relais">
      <defs>
        <marker id="relay-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 Z" fill="currentColor" />
        </marker>
      </defs>
      <g fill="none" stroke="currentColor" strokeWidth="1.5">
        {links.flatMap((targets, i) =>
          targets.map((j) => {
            const a = pos(i);
            const b = pos(j);
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy);
            // Bend to the right of the direction of travel: i→j and j→i never overlap, and long
            // links swing clear of the relays they pass.
            const off = 16 + len * 0.16;
            const c = { x: (a.x + b.x) / 2 - (dy / len) * off, y: (a.y + b.y) / 2 + (dx / len) * off };
            const edge = (p: { x: number; y: number }, r: number) => {
              const l = Math.hypot(c.x - p.x, c.y - p.y);
              return { x: p.x + ((c.x - p.x) / l) * r, y: p.y + ((c.y - p.y) / l) * r };
            };
            const s = edge(a, R);
            const e = edge(b, R + 1);
            return <path key={`${i}-${j}`} d={`M${s.x} ${s.y} Q${c.x} ${c.y} ${e.x} ${e.y}`} markerEnd="url(#relay-arrow)" />;
          }),
        )}
      </g>
      {Array.from({ length: RELAYS }, (_, i) => {
        const p = pos(i);
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={R} fill="var(--paper, #efe6cf)" stroke="currentColor" strokeWidth="2" />
            <text x={p.x} y={p.y + 6} textAnchor="middle" fontSize="17" fontWeight="bold" fontFamily="var(--mono)" fill="currentColor">
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function RelaysManualView({ rules }: ManualViewProps<RelaysRules>) {
  return (
    <>
      <p className="epigraph">« Fermer tous les relais du banc. Le câblage est secret. Ne jamais actionner un relais déjà fermé. »</p>
      <p>
        <strong>Reconnaître le module :</strong> neuf relais numérotés 1 à 9, en trois rangées de trois. Chaque relais a un drapeau dans une
        petite fenêtre, <strong>I</strong> (fermé) ou <strong>O</strong> (ouvert), et un bouton-poussoir. Aucun fil n'est visible.
      </p>
      <h4>Fonctionnement</h4>
      <p>
        Appuyer sur le bouton d'un relais le fait basculer, <strong>ainsi que tous les relais vers lesquels part une flèche</strong> sur le
        schéma ci-dessous. Les liaisons ont un sens : une flèche de 4 vers 7 ne fait pas basculer 4 quand on appuie sur 7.
      </p>
      <h4>Procédure</h4>
      <ol>
        <li>Amener les neuf drapeaux sur I.</li>
        <li>Un seul ensemble de relais convient ; l'ordre des appuis est libre tant que la règle de sécurité est respectée.</li>
      </ol>
      <p className="boxed">
        <strong>SÉCURITÉ :</strong> actionner un relais qui affiche I = court-circuit (erreur). Le basculement a lieu quand même.
      </p>
      <h4>Schéma de câblage</h4>
      <WiringDiagram links={rules.links} />
      <p className="pencil">Fais-toi dicter l'état des 9 drapeaux avant de commencer.</p>
    </>
  );
}
