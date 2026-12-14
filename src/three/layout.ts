import { SLOT_COLUMNS } from "../core/bomb";
import type { Face } from "../core/types";

/** Crate dimensions in metres (3 × 2 slots per face). */
export const CRATE = { w: 0.96, h: 0.64, d: 0.5 } as const;
export const SLOT_SIZE = 0.27;
const SLOT_PITCH = 0.295;
const ROW_Y = [0.155, -0.155] as const;

/** World-space centre of a slot and the outward normal of its face. */
export function slotPlacement(face: Face, position: number): { pos: [number, number, number]; normal: [number, number, number] } {
  const col = position % SLOT_COLUMNS;
  const row = Math.floor(position / SLOT_COLUMNS);
  const x = (col - (SLOT_COLUMNS - 1) / 2) * SLOT_PITCH;
  const y = ROW_Y[row] ?? 0;
  // Back face: reading order as seen from behind (viewer's left is world +x).
  return face === "front"
    ? { pos: [x, y, CRATE.d / 2], normal: [0, 0, 1] }
    : { pos: [-x, y, -CRATE.d / 2], normal: [0, 0, -1] };
}
