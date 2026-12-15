import { useEffect, useState } from "react";
import { defuserLine, type LinkState } from "./peer";

/** Current state of the Defuser's line, for display. */
export function useDefuserLink(): LinkState {
  const [s, setS] = useState<LinkState>(defuserLine.state);
  useEffect(() => defuserLine.subscribe(setS), []);
  return s;
}
