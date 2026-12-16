export type DifficultyId = "recrue" | "operateur" | "veteran" | "sectionD";

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  /** Digit used in the game code. */
  digit: number;
  modules: number;
  needy: number;
  timeSeconds: number;
  maxStrikes: number;
}

export interface Seal {
  /** Engraved number, 1-9. */
  number: number;
  broken: boolean;
}

export interface FactoryPlate {
  factory: string;
  year: number;
}

/** External information printed on the crate. */
export interface BombInfo {
  matricule: string;
  cells: number;
  seals: Seal[];
  plate: FactoryPlate;
}

export interface GameCode {
  /** Normalized code as displayed, e.g. "K7RX-31". */
  code: string;
  difficulty: DifficultyConfig;
  fixedManual: boolean;
  /** Seed for what the Defuser sees. */
  bombSeed: string;
  /** Seed for the manual tables (constant in fixed-manual mode). */
  rulesSeed: string;
}

export type SlotContent =
  | { kind: "timer" }
  | { kind: "empty" }
  /** `index`: 0..n-1 among regular modules (or among needy ones), in slot order. */
  | { kind: "module"; moduleId: string; index: number; needy: boolean };

export type Face = "front" | "back";

export interface Slot {
  face: Face;
  /** 0-5, reading order (left to right, top to bottom) as seen when facing that side. */
  position: number;
  content: SlotContent;
}

export interface Bomb {
  game: GameCode;
  info: BombInfo;
  slots: Slot[];
  /** Initial state of each regular module, by index. */
  moduleStates: unknown[];
  /** Initial state of each needy module, by needy index. */
  needyStates: unknown[];
}
