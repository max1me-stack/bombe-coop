import { lazy, Suspense, useState } from "react";
import type { GameState } from "./core/game";
import type { Bomb } from "./core/types";
import { Home } from "./screens/Home";
import { DefuserSetup } from "./screens/DefuserSetup";

// The 3D engine is only loaded for the Defuser: the manual stays light.
const DefuserBomb = lazy(() => import("./screens/DefuserBomb").then((m) => ({ default: m.DefuserBomb })));
import { Manual } from "./screens/Manual";
import { GameOver } from "./screens/GameOver";
import { defuserLine } from "./net/peer";

type Screen =
  | { name: "home" }
  | { name: "setup" }
  | { name: "bomb"; bomb: Bomb }
  | { name: "manual" }
  | { name: "over"; bomb: Bomb; state: GameState };

export function App() {
  // A link with ?code=… (shared by the Defuser) opens the manual directly.
  const [screen, setScreen] = useState<Screen>(() => (new URLSearchParams(location.search).has("code") ? { name: "manual" } : { name: "home" }));
  const home = () => {
    defuserLine.close(800); // back home: the Defuser's line closes (no-op for the Expert)
    setScreen({ name: "home" });
  };

  switch (screen.name) {
    case "home":
      return <Home onDefuser={() => setScreen({ name: "setup" })} onExpert={() => setScreen({ name: "manual" })} />;
    case "setup":
      return <DefuserSetup onBack={home} onStart={(bomb) => setScreen({ name: "bomb", bomb })} />;
    case "bomb":
      return (
        <Suspense fallback={<main className="menu"><p className="hint">Chargement de la caisse…</p></main>}>
          <DefuserBomb
            // New key per game so state never leaks between games.
            key={screen.bomb.game.code}
            bomb={screen.bomb}
            onEnd={(state) => setScreen({ name: "over", bomb: screen.bomb, state })}
            onQuit={home}
          />
        </Suspense>
      );
    case "manual":
      return (
        <Manual
          onBack={() => {
            history.replaceState(null, "", location.pathname); // forget ?code= so Home stays home
            home();
          }}
        />
      );
    case "over":
      return <GameOver bomb={screen.bomb} state={screen.state} onReplay={() => setScreen({ name: "setup" })} onHome={home} />;
  }
}
