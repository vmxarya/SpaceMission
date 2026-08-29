export type MaterialKey = "water" | "iron" | "fabric";
export type EnvironmentId = "pad" | "control" | "station";
export type BuildId = "launchPad" | "engine" | "hull" | "suit" | "guidance";
export type CheckId = "fuel" | "navigation" | "crew";

export type Inventory = Record<MaterialKey, number>;

export interface BuildDefinition {
  id: BuildId;
  title: string;
  subtitle: string;
  icon: string;
  cost: Inventory;
  prerequisites: BuildId[];
  reward: number;
  durationMs: number;
}

export interface GameState {
  inventory: Inventory;
  built: Record<BuildId, boolean>;
  checks: Record<CheckId, boolean>;
  credits: number;
  launchAuthorized: boolean;
  launchComplete: boolean;
  stationOnline: boolean;
}

export const BUILD_DEFINITIONS: BuildDefinition[] = [
  {
    id: "launchPad",
    title: "Launch Pad",
    subtitle: "Stabilize the platform",
    icon: "foundation",
    cost: { water: 3, iron: 6, fabric: 2 },
    prerequisites: [],
    reward: 20,
    durationMs: 2400,
  },
  {
    id: "engine",
    title: "Fusion Engine",
    subtitle: "Power the ascent",
    icon: "settings-input-component",
    cost: { water: 4, iron: 8, fabric: 2 },
    prerequisites: ["launchPad"],
    reward: 30,
    durationMs: 2600,
  },
  {
    id: "hull",
    title: "Rocket Hull",
    subtitle: "Protect the flight system",
    icon: "rocket-launch",
    cost: { water: 3, iron: 8, fabric: 4 },
    prerequisites: ["engine"],
    reward: 40,
    durationMs: 2800,
  },
  {
    id: "suit",
    title: "Space Suit",
    subtitle: "Prepare the explorer",
    icon: "accessibility-new",
    cost: { water: 3, iron: 4, fabric: 8 },
    prerequisites: ["hull"],
    reward: 45,
    durationMs: 2500,
  },
  {
    id: "guidance",
    title: "Guidance Core",
    subtitle: "Lock the orbital trajectory",
    icon: "gps-fixed",
    cost: { water: 5, iron: 6, fabric: 3 },
    prerequisites: ["hull", "suit"],
    reward: 60,
    durationMs: 2700,
  },
];

export const CHECKS: Array<{ id: CheckId; title: string; detail: string; icon: string }> = [
  { id: "fuel", title: "Fuel pressure", detail: "Balance coolant reserves", icon: "water-drop" },
  { id: "navigation", title: "Navigation", detail: "Align the orbital corridor", icon: "my-location" },
  { id: "crew", title: "Crew seal", detail: "Confirm suit integrity", icon: "verified-user" },
];

export const initialGameState: GameState = {
  inventory: { water: 12, iron: 12, fabric: 12 },
  built: { launchPad: false, engine: false, hull: false, suit: false, guidance: false },
  checks: { fuel: false, navigation: false, crew: false },
  credits: 0,
  launchAuthorized: false,
  launchComplete: false,
  stationOnline: false,
};

export const materialLabel: Record<MaterialKey, string> = {
  water: "Water",
  iron: "Iron",
  fabric: "Fabric",
};

export function getBuild(id: BuildId) {
  return BUILD_DEFINITIONS.find((build) => build.id === id)!;
}

export function hasMaterials(inventory: Inventory, cost: Inventory) {
  return (Object.keys(cost) as MaterialKey[]).every((key) => inventory[key] >= cost[key]);
}

export function canBuild(state: GameState, id: BuildId) {
  const build = getBuild(id);
  return !state.built[id] && build.prerequisites.every((required) => state.built[required]) && hasMaterials(state.inventory, build.cost);
}

export function lootMaterial(state: GameState, material: MaterialKey, amount: number): GameState {
  return {
    ...state,
    inventory: { ...state.inventory, [material]: state.inventory[material] + amount },
  };
}

export function completeBuild(state: GameState, id: BuildId): GameState {
  if (!canBuild(state, id)) return state;
  const build = getBuild(id);
  const inventory = { ...state.inventory };
  (Object.keys(build.cost) as MaterialKey[]).forEach((key) => {
    inventory[key] -= build.cost[key];
  });
  return {
    ...state,
    inventory,
    built: { ...state.built, [id]: true },
    credits: state.credits + build.reward,
  };
}

export function controlRoomUnlocked(state: GameState) {
  return state.built.launchPad && state.built.engine && state.built.hull && state.built.suit && state.built.guidance;
}

export function stationUnlocked(state: GameState) {
  return state.launchComplete;
}

export function canPerformCheck(state: GameState) {
  return controlRoomUnlocked(state) && !state.launchAuthorized;
}

export function performSystemCheck(state: GameState, id: CheckId): GameState {
  if (!canPerformCheck(state) || state.checks[id]) return state;
  const checks = { ...state.checks, [id]: true };
  const allChecksComplete = CHECKS.every((check) => checks[check.id]);
  return {
    ...state,
    checks,
    launchAuthorized: allChecksComplete,
    credits: state.credits + (allChecksComplete ? 90 : 15),
    inventory: allChecksComplete
      ? {
          water: state.inventory.water + 2,
          iron: state.inventory.iron + 2,
          fabric: state.inventory.fabric + 2,
        }
      : state.inventory,
  };
}

export function launchMission(state: GameState): GameState {
  if (!state.launchAuthorized || state.launchComplete) return state;
  return { ...state, launchComplete: true, credits: state.credits + 150 };
}

export function deployStation(state: GameState): GameState {
  if (!state.launchComplete || state.stationOnline) return state;
  return {
    ...state,
    stationOnline: true,
    credits: state.credits + 100,
    inventory: {
      water: state.inventory.water + 4,
      iron: state.inventory.iron + 4,
      fabric: state.inventory.fabric + 4,
    },
  };
}
