import type { AnyModuleLogic } from "../core/module";
import { breakersLogic } from "./breakers/logic";
import { dialLogic } from "./dial/logic";
import { patchLogic } from "./patch/logic";
import { scopeLogic } from "./scope/logic";
import { tapeLogic } from "./tape/logic";
import { ordersLogic } from "./orders/logic";
import { barrelLogic } from "./barrel/logic";
import { harnessLogic } from "./harness/logic";
import { relaysLogic } from "./relays/logic";
import { radioLogic } from "./radio/logic";
import { radiationLogic } from "./radiation/logic";

/** Every implemented module, pure logic only (usable by core and tests). */
export const MODULE_LOGICS: readonly AnyModuleLogic[] = [dialLogic, patchLogic, breakersLogic, scopeLogic, tapeLogic, ordersLogic, barrelLogic, harnessLogic, relaysLogic, radioLogic, radiationLogic];

export function getLogic(id: string): AnyModuleLogic {
  const m = MODULE_LOGICS.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown module ${id}`);
  return m;
}
