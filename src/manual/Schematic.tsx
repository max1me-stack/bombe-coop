import type { ReactNode } from "react";

/**
 * Technical drawings of each module, in ink, for the "Reconnaître le module" paragraph.
 * Drawn in SVG with the ink colour of the manual. Decorative help only: the rules never depend on them.
 */
function Figure({ n, caption, legend, children, w = 320, h = 200 }: { n: string; caption: string; legend: string; children: ReactNode; w?: number; h?: number }) {
  return (
    <figure className="schematic">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={caption}>
        <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          {children}
        </g>
      </svg>
      <figcaption>
        Fig. {n} — {caption}
        <br />
        <span className="legend">{legend}</span>
      </figcaption>
    </figure>
  );
}

const Label = ({ x, y, children, anchor = "middle" }: { x: number; y: number; children: ReactNode; anchor?: "start" | "middle" | "end" }) => (
  <text x={x} y={y} textAnchor={anchor} fill="currentColor" stroke="none" fontSize="9" fontFamily="var(--mono)" letterSpacing="0.5">
    {children}
  </text>
);

/** Leader line from a part to its callout letter. */
const Callout = ({ x1, y1, x2, y2, l }: { x1: number; y1: number; x2: number; y2: number; l: string }) => (
  <>
    <path d={`M${x1} ${y1} L${x2} ${y2}`} strokeWidth="0.7" strokeDasharray="2 2" />
    <circle cx={x2} cy={y2} r="6" strokeWidth="0.9" />
    <Label x={x2} y={y2 + 3}>
      {l}
    </Label>
  </>
);

const Plate = ({ children }: { children: ReactNode }) => (
  <>
    <rect x="70" y="10" width="180" height="180" rx="4" />
    {[
      [78, 18],
      [242, 18],
      [78, 182],
      [242, 182],
    ].map(([x, y]) => (
      <g key={`${x}${y}`}>
        <circle cx={x} cy={y} r="3" />
        <path d={`M${x! - 2} ${y! - 1} L${x! + 2} ${y! + 1}`} strokeWidth="0.8" />
      </g>
    ))}
    {children}
  </>
);

export function DialSchematic({ n }: { n: string }) {
  const holes = Array.from({ length: 10 }, (_, i) => {
    const a = ((-60 - i * 28) * Math.PI) / 180;
    return [140 + Math.cos(a) * 40, 110 - Math.sin(a) * 40] as const;
  });
  return (
    <Figure n={n} caption="Cadran de liaison, vue de face" legend="A étiquette en relief · B cadran rotatif · C combiné sur sa fourche">
      <Plate>
        <circle cx="140" cy="110" r="55" />
        <circle cx="140" cy="110" r="18" />
        {holes.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="8" />
        ))}
        <path d="M184 150 L194 138" strokeWidth="2.2" />
        <rect x="205" y="40" width="26" height="130" rx="10" />
        <path d="M210 60 L226 60 M210 150 L226 150" strokeWidth="0.8" />
        <rect x="100" y="22" width="80" height="14" rx="2" strokeDasharray="1 1.5" />
      </Plate>
      <Callout x1={110} y1={29} x2={30} y2={30} l="A" />
      <Callout x1={88} y1={110} x2={30} y2={110} l="B" />
      <Callout x1={231} y1={100} x2={290} y2={100} l="C" />
    </Figure>
  );
}

export function PatchSchematic({ n }: { n: string }) {
  const xs = [95, 127.5, 160, 192.5, 225];
  return (
    <Figure n={n} caption="Tableau de brassage, vue de face" legend="A jacks et plaques gravées · B cordons 1, 2, 3 sur leur crochet · C levier ÉTABLIR">
      <Plate>
        <Label x={160} y={34}>ORIGINE</Label>
        <Label x={160} y={118}>DESTINATION</Label>
        {xs.map((x) => (
          <g key={x}>
            <circle cx={x} cy={52} r="7" />
            <circle cx={x} cy={52} r="3" />
            <rect x={x - 13} y={63} width="26" height="8" />
            <circle cx={x} cy={88} r="7" />
            <circle cx={x} cy={88} r="3" />
            <rect x={x - 13} y={99} width="26" height="8" />
          </g>
        ))}
        <path d="M127 71 L120 78" strokeWidth="0.8" />
        <path d="M95 152 q0 -8 5 -10 M127 152 q0 -8 5 -10 M160 152 q0 -8 5 -10" strokeWidth="2.6" />
        <rect x="200" y="135" width="34" height="30" />
        <path d="M217 150 L217 140" strokeWidth="2.4" />
        <circle cx="217" cy="139" r="3.5" />
      </Plate>
      <Callout x1={70} y1={52} x2={30} y2={52} l="A" />
      <Callout x1={92} y1={148} x2={30} y2={148} l="B" />
      <Callout x1={234} y1={150} x2={290} y2={150} l="C" />
    </Figure>
  );
}

export function BreakersSchematic({ n }: { n: string }) {
  const xs = [92, 119, 146, 173, 200, 227];
  return (
    <Figure n={n} caption="Tableau de charge, vue de face" legend="A ampèremètre · B six disjoncteurs et leurs plaques · C levier ARMER LE SECTEUR">
      <Plate>
        <circle cx="140" cy="62" r="38" />
        <path d="M110 70 A32 32 0 0 1 170 70" strokeWidth="0.8" />
        <path d="M160 52 A32 32 0 0 1 170 70" strokeWidth="5" strokeOpacity="0.25" />
        <path d="M140 62 L120 46" />
        <Label x={140} y={88}>A</Label>
        {xs.map((x) => (
          <g key={x}>
            <rect x={x - 9} y={118} width="18" height="30" rx="2" />
            <path d={`M${x} 133 L${x} 122`} strokeWidth="3" />
            <rect x={x - 10} y={154} width="20" height="8" />
          </g>
        ))}
        <rect x="200" y="30" width="30" height="40" />
        <path d="M215 50 L215 38" strokeWidth="2.4" />
        <circle cx="215" cy="37" r="3.5" />
      </Plate>
      <Callout x1={102} y1={62} x2={30} y2={62} l="A" />
      <Callout x1={83} y1={133} x2={30} y2={133} l="B" />
      <Callout x1={230} y1={50} x2={290} y2={50} l="C" />
    </Figure>
  );
}

export function ScopeSchematic({ n }: { n: string }) {
  return (
    <Figure n={n} caption="Oscilloscope, vue de face" legend="A écran quadrillé · B commutateurs VOIE X et VOIE Y (crans 1 à 6) · C bouton SYNCHRO">
      <Plate>
        <circle cx="132" cy="96" r="52" />
        <circle cx="132" cy="96" r="58" />
        <path d="M84 96 H180 M132 48 V144" strokeWidth="0.6" strokeDasharray="2 2" />
        <path d="M100 96 C110 60, 125 60, 132 96 S154 132, 164 96" strokeWidth="1.6" />
        {[60, 118].map((y) => (
          <g key={y}>
            <circle cx="218" cy={y} r="13" />
            <rect x="215" y={y - 12} width="6" height="14" rx="2" />
          </g>
        ))}
        <circle cx="218" cy="162" r="9" />
        <circle cx="218" cy="162" r="6" />
      </Plate>
      <Callout x1={80} y1={96} x2={30} y2={96} l="A" />
      <Callout x1={231} y1={89} x2={290} y2={89} l="B" />
      <Callout x1={227} y1={162} x2={290} y2={162} l="C" />
    </Figure>
  );
}

export function TapeSchematic({ n }: { n: string }) {
  return (
    <Figure n={n} caption="Lecteur de bande perforée, vue de face" legend="A fenêtre de lecture (une rangée, flèche ▲ ou ▼) · B manivelle · C touches de canal 1 à 5 · D touche PERFORER · E sortie de la bande perforée">
      <Plate>
        <rect x="40" y="34" width="150" height="40" />
        <rect x="46" y="40" width="138" height="28" strokeDasharray="3 2" />
        {[60, 78, 108, 126, 144].map((x, i) => (
          <circle key={x} cx={x} cy="54" r="6" fill={i % 2 ? "none" : "currentColor"} />
        ))}
        <circle cx="93" cy="54" r="2" fill="currentColor" />
        <circle cx="232" cy="54" r="16" />
        <path d="M232 54 L232 38" strokeWidth="3" />
        {[50, 78, 106, 134, 162].map((x) => (
          <rect key={x} x={x} y="110" width="22" height="20" rx="2" />
        ))}
        <rect x="204" y="110" width="44" height="20" rx="2" />
        <rect x="44" y="150" width="150" height="8" />
      </Plate>
      <Callout x1={40} y1={54} x2={14} y2={54} l="A" />
      <Callout x1={248} y1={54} x2={290} y2={54} l="B" />
      <Callout x1={61} y1={130} x2={30} y2={150} l="C" />
      <Callout x1={248} y1={120} x2={290} y2={120} l="D" />
      <Callout x1={194} y1={154} x2={290} y2={170} l="E" />
    </Figure>
  );
}

export function OrdersSchematic({ n }: { n: string }) {
  return (
    <Figure n={n} caption="Ordres de mission, vue de face" legend="A fente de sortie des ordres · B ordre tapé (unité, date, matricule, signataire) · C cachet rond à étoile · D tampons APPROUVÉ et REJETÉ">
      <Plate>
        <rect x="40" y="26" width="150" height="10" />
        <rect x="48" y="36" width="134" height="140" />
        {[56, 70, 84, 98, 112, 126].map((y) => (
          <path key={y} d={`M58 ${y} H${y % 28 ? 150 : 128}`} strokeWidth="0.8" />
        ))}
        <circle cx="158" cy="152" r="16" />
        <path d="M158 140 L161 149 L170 149 L163 155 L166 164 L158 158 L150 164 L153 155 L146 149 L155 149 Z" strokeWidth="0.8" />
        {[66, 128].map((y) => (
          <g key={y}>
            <rect x="212" y={y - 12} width="48" height="24" rx="2" />
            <circle cx="248" cy={y} r="7" />
          </g>
        ))}
      </Plate>
      <Callout x1={40} y1={31} x2={14} y2={31} l="A" />
      <Callout x1={48} y1={90} x2={14} y2={100} l="B" />
      <Callout x1={150} y1={166} x2={110} y2={192} l="C" />
      <Callout x1={260} y1={66} x2={292} y2={66} l="D" />
    </Figure>
  );
}

export function BarrelSchematic({ n }: { n: string }) {
  const cx = 160, cy = 108;
  return (
    <Figure n={n} caption="Barillet de détonateurs, vue de face" legend="A loupe d'extraction (lot lisible ici) · B chambre et tête de détonateur · C numéro de chambre (I à VI) · D levier EXTRAIRE · E bac de récupération">
      <Plate>
        <circle cx={cx} cy={cy} r="52" />
        <circle cx={cx} cy={cy} r="8" />
        {Array.from({ length: 6 }, (_, i) => {
          const a = -Math.PI / 2 + (i * Math.PI) / 3;
          return <circle key={i} cx={cx + 32 * Math.cos(a)} cy={cy + 32 * Math.sin(a)} r="11" />;
        })}
        <polygon points={Array.from({ length: 6 }, (_, i) => `${cx + 7 * Math.cos((i * Math.PI) / 3)},${cy - 32 + 7 * Math.sin((i * Math.PI) / 3)}`).join(" ")} />
        <rect x={cx - 16} y={cy - 92} width="32" height="20" rx="3" />
        <circle cx={cx} cy={cy - 82} r="7" strokeDasharray="2 1.5" />
        <rect x="216" y="40" width="14" height="40" rx="3" />
        <path d="M223 40 L223 26" strokeWidth="3" />
        <rect x="120" y="170" width="80" height="12" />
      </Plate>
      <Label x={cx + 44} y={cy + 30}>III</Label>
      <Callout x1={cx - 16} y1={cy - 82} x2={30} y2={30} l="A" />
      <Callout x1={cx - 30} y1={cy + 18} x2={30} y2={130} l="B" />
      <Callout x1={cx + 50} y1={cy + 28} x2={290} y2={150} l="C" />
      <Callout x1={230} y1={60} x2={290} y2={60} l="D" />
      <Callout x1={200} y1={176} x2={290} y2={185} l="E" />
    </Figure>
  );
}

export function HarnessSchematic({ n }: { n: string }) {
  const ys = [36, 60, 84, 108, 132, 156];
  return (
    <Figure n={n} caption="Faisceau d'amorçage, vue de face" legend="A barrette de gauche, bornes 1 à 6 · B barrette de droite, bornes A à F · C fil uni · D fil à rayure (traceur)">
      <Plate>
        <rect x="84" y="24" width="22" height="144" rx="2" />
        <rect x="214" y="24" width="22" height="144" rx="2" />
        {ys.map((y, i) => (
          <g key={y}>
            <circle cx="95" cy={y} r="5" />
            <circle cx="225" cy={y} r="5" />
            <Label x={76} y={y + 3}>{i + 1}</Label>
            <Label x={244} y={y + 3}>{"ABCDEF"[i]}</Label>
          </g>
        ))}
        <path d="M100 60 C150 60 170 132 220 132" strokeWidth="3" />
        <path d="M100 108 C150 108 170 36 220 36" strokeWidth="3" strokeDasharray="6 3" />
        <path d="M100 156 C150 156 170 84 220 84" strokeWidth="3" />
      </Plate>
      <Callout x1={84} y1={160} x2={30} y2={170} l="A" />
      <Callout x1={236} y1={160} x2={290} y2={170} l="B" />
      <Callout x1={150} y1={80} x2={30} y2={40} l="C" />
      <Callout x1={170} y1={70} x2={290} y2={40} l="D" />
    </Figure>
  );
}

export function RelaysSchematic({ n }: { n: string }) {
  return (
    <Figure n={n} caption="Banc de relais, vue de face" legend="A numéro du relais · B fenêtre du drapeau (I fermé, O ouvert) · C bouton-poussoir">
      <Plate>
        {Array.from({ length: 9 }, (_, i) => {
          const x = 88 + (i % 3) * 54;
          const y = 26 + Math.floor(i / 3) * 54;
          return (
            <g key={i}>
              <rect x={x} y={y} width="36" height="44" rx="2" />
              <rect x={x + 9} y={y + 6} width="18" height="14" />
              <Label x={x + 18} y={y + 17}>{i % 2 ? "O" : "I"}</Label>
              <circle cx={x + 18} cy={y + 32} r="6" />
              <Label x={x + 4} y={y - 3} anchor="start">{i + 1}</Label>
            </g>
          );
        })}
      </Plate>
      <Callout x1={92} y1={23} x2={30} y2={30} l="A" />
      <Callout x1={97} y1={45} x2={30} y2={80} l="B" />
      <Callout x1={100} y1={58} x2={30} y2={130} l="C" />
    </Figure>
  );
}

export function RadioSchematic({ n }: { n: string }) {
  return (
    <Figure n={n} caption="Poste radio, vue de face" legend="A haut-parleur · B voyant APPEL · C indicateur de signal · D bande du téléscripteur (défi) · E compteur DÉLAI · F touches à plaquette">
      <Plate>
        <circle cx="122" cy="62" r="34" />
        {Array.from({ length: 5 }, (_, r) => <path key={r} d={`M${98 + (r % 2) * 3} ${44 + r * 9} H${146 - (r % 2) * 3}`} strokeDasharray="1.5 3" />)}
        <circle cx="160" cy="106" r="4" />
        <rect x="172" y="24" width="62" height="24" />
        <path d="M184 44 A22 22 0 0 1 222 44" strokeWidth="0.8" />
        <path d="M203 46 L214 32" />
        <rect x="172" y="56" width="62" height="20" rx="2" />
        <rect x="178" y="61" width="50" height="11" />
        <Label x={203} y={70}>K-T</Label>
        <rect x="186" y="84" width="34" height="16" />
        <path d="M203 84 V100" />
        <Label x={194} y={95}>3</Label>
        <Label x={212} y={95}>8</Label>
        {Array.from({ length: 6 }, (_, i) => {
          const x = 86 + (i % 3) * 52;
          const y = 120 + Math.floor(i / 3) * 34;
          return (
            <g key={i}>
              <rect x={x} y={y} width="44" height="24" rx="3" />
              <rect x={x + 4} y={y + 5} width="36" height="14" strokeWidth="0.8" />
            </g>
          );
        })}
      </Plate>
      <Callout x1={92} y1={50} x2={30} y2={30} l="A" />
      <Callout x1={156} y1={106} x2={30} y2={70} l="B" />
      <Callout x1={234} y1={30} x2={290} y2={30} l="C" />
      <Callout x1={234} y1={66} x2={290} y2={70} l="D" />
      <Callout x1={220} y1={92} x2={290} y2={110} l="E" />
      <Callout x1={86} y1={150} x2={30} y2={150} l="F" />
    </Figure>
  );
}

export function RadiationSchematic({ n }: { n: string }) {
  return (
    <Figure n={n} caption="Compteur de radiation, vue de face" legend="A cadran RAYONNEMENT (zone hachurée 80-100) · B compteur ISOTOPE · C râtelier : verrou, barres d’absorption, numéros 1 à 4 · D fourreau INSÉRER">
      <Plate>
        <rect x="80" y="20" width="150" height="70" />
        <path d="M110 80 A48 48 0 0 1 200 80" />
        <path d="M188 58 A48 48 0 0 1 200 80" strokeWidth="5" strokeDasharray="1.5 1.5" />
        <path d="M155 84 L130 52" />
        <rect x="192" y="102" width="40" height="18" />
        <Label x={212} y={115}>47</Label>
        <path d="M84 110 H168" strokeWidth="2.2" />
        {Array.from({ length: 4 }, (_, i) => {
          const x = 92 + i * 20;
          return (
            <g key={i}>
              <circle cx={x} cy={100} r="2.5" />
              <rect x={x - 4} y={103} width="8" height="7" rx="1.5" />
              <path d={`M${x - 3} 110 V166 M${x + 3} 110 V166`} />
              <path d={`M${x - 3} ${122 + i * 7} L${x - 1.5} ${124 + i * 7} V${129 + i * 7} L${x - 3} ${131 + i * 7} M${x + 3} ${122 + i * 7} L${x + 1.5} ${124 + i * 7} V${129 + i * 7} L${x + 3} ${131 + i * 7}`} strokeWidth="0.9" />
            </g>
          );
        })}
        <rect x="84" y="164" width="84" height="12" rx="2" />
        {Array.from({ length: 4 }, (_, i) => <Label key={i} x={92 + i * 20} y={173}>{i + 1}</Label>)}
        <rect x="190" y="140" width="46" height="22" rx="3" />
        <circle cx="213" cy="149" r="4" strokeWidth="1.8" />
      </Plate>
      <Callout x1={100} y1={30} x2={30} y2={30} l="A" />
      <Callout x1={232} y1={110} x2={290} y2={100} l="B" />
      <Callout x1={88} y1={140} x2={30} y2={140} l="C" />
      <Callout x1={236} y1={152} x2={290} y2={152} l="D" />
    </Figure>
  );
}
