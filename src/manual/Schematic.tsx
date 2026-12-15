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
