import { breakersLogic } from "./breakers/logic";
import { BreakersBombView } from "./breakers/BombView";
import { BreakersManualView } from "./breakers/ManualView";
import { dialLogic } from "./dial/logic";
import { DialBombView } from "./dial/BombView";
import { DialManualView } from "./dial/ManualView";
import { patchLogic } from "./patch/logic";
import { PatchBombView } from "./patch/BombView";
import { PatchManualView } from "./patch/ManualView";
import { scopeLogic } from "./scope/logic";
import { ScopeBombView } from "./scope/BombView";
import { ScopeManualView } from "./scope/ManualView";
import { tapeLogic } from "./tape/logic";
import { TapeBombView } from "./tape/BombView";
import { TapeManualView } from "./tape/ManualView";
import { ordersLogic } from "./orders/logic";
import { OrdersBombView } from "./orders/BombView";
import { OrdersManualView } from "./orders/ManualView";
import { barrelLogic } from "./barrel/logic";
import { BarrelBombView } from "./barrel/BombView";
import { BarrelManualView } from "./barrel/ManualView";
import { harnessLogic } from "./harness/logic";
import { HarnessBombView } from "./harness/BombView";
import { HarnessManualView } from "./harness/ManualView";
import { relaysLogic } from "./relays/logic";
import { RelaysBombView } from "./relays/BombView";
import { RelaysManualView } from "./relays/ManualView";
import { radioLogic } from "./radio/logic";
import { RadioBombView } from "./radio/BombView";
import { RadioManualView } from "./radio/ManualView";
import { radiationLogic } from "./radiation/logic";
import { RadiationBombView } from "./radiation/BombView";
import { RadiationManualView } from "./radiation/ManualView";
import type { ModuleDefinition } from "./view";

/** Logic + 3D view + manual section of each module. Order = order in the manual. */
export const MODULES: readonly ModuleDefinition[] = [
  { logic: dialLogic, BombView: DialBombView, ManualView: DialManualView },
  { logic: patchLogic, BombView: PatchBombView, ManualView: PatchManualView },
  { logic: breakersLogic, BombView: BreakersBombView, ManualView: BreakersManualView },
  { logic: scopeLogic, BombView: ScopeBombView, ManualView: ScopeManualView },
  { logic: tapeLogic, BombView: TapeBombView, ManualView: TapeManualView },
  { logic: ordersLogic, BombView: OrdersBombView, ManualView: OrdersManualView },
  { logic: barrelLogic, BombView: BarrelBombView, ManualView: BarrelManualView },
  { logic: harnessLogic, BombView: HarnessBombView, ManualView: HarnessManualView },
  { logic: relaysLogic, BombView: RelaysBombView, ManualView: RelaysManualView },
  { logic: radioLogic, BombView: RadioBombView, ManualView: RadioManualView },
  { logic: radiationLogic, BombView: RadiationBombView, ManualView: RadiationManualView },
];

export function getModule(id: string): ModuleDefinition | undefined {
  return MODULES.find((m) => m.logic.id === id);
}
