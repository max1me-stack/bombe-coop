import type { FC } from "react";
import type { AnyModuleLogic } from "../core/module";
import { breakersLogic } from "./breakers/logic";
import { BreakersManualView } from "./breakers/ManualView";
import { dialLogic } from "./dial/logic";
import { DialManualView } from "./dial/ManualView";
import { patchLogic } from "./patch/logic";
import { PatchManualView } from "./patch/ManualView";
import { scopeLogic } from "./scope/logic";
import { ScopeManualView } from "./scope/ManualView";
import { tapeLogic } from "./tape/logic";
import { TapeManualView } from "./tape/ManualView";
import { ordersLogic } from "./orders/logic";
import { OrdersManualView } from "./orders/ManualView";
import { barrelLogic } from "./barrel/logic";
import { BarrelManualView } from "./barrel/ManualView";
import { harnessLogic } from "./harness/logic";
import { HarnessManualView } from "./harness/ManualView";
import { relaysLogic } from "./relays/logic";
import { RelaysManualView } from "./relays/ManualView";
import { radioLogic } from "./radio/logic";
import { RadioManualView } from "./radio/ManualView";
import { radiationLogic } from "./radiation/logic";
import { RadiationManualView } from "./radiation/ManualView";
import type { ManualViewProps } from "./view";
import { BreakersSchematic, DialSchematic, PatchSchematic, ScopeSchematic, TapeSchematic, OrdersSchematic, BarrelSchematic, HarnessSchematic, RelaysSchematic, RadioSchematic, RadiationSchematic } from "../manual/Schematic";

/** Manual sections only (no Three.js), in manual order. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const MANUAL_SECTIONS: ReadonlyArray<{ logic: AnyModuleLogic; ManualView: FC<ManualViewProps<any>>; Schematic: FC<{ n: string }> }> = [
  { logic: dialLogic, ManualView: DialManualView, Schematic: DialSchematic },
  { logic: patchLogic, ManualView: PatchManualView, Schematic: PatchSchematic },
  { logic: breakersLogic, ManualView: BreakersManualView, Schematic: BreakersSchematic },
  { logic: scopeLogic, ManualView: ScopeManualView, Schematic: ScopeSchematic },
  { logic: tapeLogic, ManualView: TapeManualView, Schematic: TapeSchematic },
  { logic: ordersLogic, ManualView: OrdersManualView, Schematic: OrdersSchematic },
  { logic: barrelLogic, ManualView: BarrelManualView, Schematic: BarrelSchematic },
  { logic: harnessLogic, ManualView: HarnessManualView, Schematic: HarnessSchematic },
  { logic: relaysLogic, ManualView: RelaysManualView, Schematic: RelaysSchematic },
];

/** Needy modules, in their own chapter of the manual. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const NEEDY_SECTIONS: ReadonlyArray<{ logic: AnyModuleLogic; ManualView: FC<ManualViewProps<any>>; Schematic: FC<{ n: string }> }> = [
  { logic: radioLogic, ManualView: RadioManualView, Schematic: RadioSchematic },
  { logic: radiationLogic, ManualView: RadiationManualView, Schematic: RadiationSchematic },
];
