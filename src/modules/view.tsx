import type { ThreeEvent } from "@react-three/fiber";
import type { FC } from "react";
import type { AnyModuleLogic } from "../core/module";

/**
 * 3D view of one module, drawn in the slot's local space:
 * x, y in [-0.135, 0.135] (metres), z = 0 on the plate surface, +z towards the player.
 */
export interface BombViewProps<S, A> {
  state: S;
  onAction(action: A): void;
  /** True when the camera is zoomed on this module: only then do clicks act on it. */
  active: boolean;
}

export interface ManualViewProps<R> {
  rules: R;
}

export interface ModuleDefinition {
  logic: AnyModuleLogic;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  BombView: FC<BombViewProps<any, any>>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ManualView: FC<ManualViewProps<any>>;
}

/**
 * Click handler for a part of a module. When the module is not zoomed in, the click
 * bubbles up to the slot (which zooms). Drags (rotating the crate) are ignored.
 */
export function onPart(active: boolean, fn: (e: ThreeEvent<MouseEvent>) => void) {
  return (e: ThreeEvent<MouseEvent>) => {
    if (!active || e.delta > 4) return;
    e.stopPropagation();
    fn(e);
  };
}

/** Pointer cursor on hover when the part is interactive. */
export function hoverProps(active: boolean) {
  return {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      if (!active) return;
      e.stopPropagation();
      document.body.style.cursor = "pointer";
    },
    onPointerOut: () => {
      document.body.style.cursor = "";
    },
  };
}

/**
 * Fraction of the remaining distance to cover this frame when easing towards a target at `rate`.
 * Frame-rate independent, and the step is capped so that one slow frame (a click that triggers a
 * redraw, a texture upload) never makes a part jump to its end position.
 */
export function ease(rate: number, dt: number): number {
  return 1 - Math.exp(-Math.min(dt, 1 / 30) * rate);
}

/** Frame duration, capped for the same reason, for parts that move at a constant speed. */
export const frameStep = (dt: number) => Math.min(dt, 1 / 30);
