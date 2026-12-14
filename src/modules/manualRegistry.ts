import type { FC } from "react";
import type { AnyModuleLogic } from "../core/module";
import { breakersLogic } from "./breakers/logic";
import { BreakersManualView } from "./breakers/ManualView";
import { dialLogic } from "./dial/logic";
import { DialManualView } from "./dial/ManualView";
import { patchLogic } from "./patch/logic";
import { PatchManualView } from "./patch/ManualView";
import type { ManualViewProps } from "./view";

/** Manual sections only (no Three.js), in manual order. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const MANUAL_SECTIONS: ReadonlyArray<{ logic: AnyModuleLogic; ManualView: FC<ManualViewProps<any>> }> = [
  { logic: dialLogic, ManualView: DialManualView },
  { logic: patchLogic, ManualView: PatchManualView },
  { logic: breakersLogic, ManualView: BreakersManualView },
];
