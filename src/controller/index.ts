import { craterBrigadeManifest } from "../manifest.js";
import {
  buildCraterBrigadeControllerModel,
  type ControllerRenderContext
} from "./CraterBrigadeController.js";

export const controllerGame = {
  id: craterBrigadeManifest.id,
  layoutKey: craterBrigadeManifest.controllerLayout,
  buildLayout(context: ControllerRenderContext) {
    return buildCraterBrigadeControllerModel(context);
  }
} as const;

export { buildCraterBrigadeControllerModel };
