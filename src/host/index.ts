import type { HostGame } from "@open-party-lab/game-core";
import { craterBrigadeManifest } from "../manifest.js";
import { mountCraterBrigadeHost } from "./HostView.js";

export const hostGame: HostGame = {
  id: craterBrigadeManifest.id,
  displayName: craterBrigadeManifest.displayName,
  mountDom: mountCraterBrigadeHost
};
