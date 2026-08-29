import { describe, expect, it } from "vitest";

import { completeBuild, controlRoomUnlocked, initialGameState, launchMission, lootMaterial, performSystemCheck } from "../lib/game-state";

describe("Orbital Forge progression", () => {
  it("adds gathered material to the shared inventory", () => {
    const updated = lootMaterial(initialGameState, "iron", 3);
    expect(updated.inventory.iron).toBe(15);
    expect(updated.inventory.water).toBe(12);
  });

  it("does not build an item before its prerequisites are met", () => {
    const blocked = completeBuild(initialGameState, "engine");
    expect(blocked).toBe(initialGameState);
  });

  it("unlocks mission control only after the full construction chain", () => {
    const prepared = {
      ...initialGameState,
      built: { launchPad: true, engine: true, hull: true, suit: true, guidance: true },
    };
    expect(controlRoomUnlocked(prepared)).toBe(true);
  });

  it("requires launch authorization before launch", () => {
    expect(launchMission(initialGameState)).toBe(initialGameState);
  });

  it("authorizes launch when all system checks are completed", () => {
    const prepared = {
      ...initialGameState,
      built: { launchPad: true, engine: true, hull: true, suit: true, guidance: true },
    };
    const fuel = performSystemCheck(prepared, "fuel");
    const navigation = performSystemCheck(fuel, "navigation");
    const cleared = performSystemCheck(navigation, "crew");
    expect(cleared.launchAuthorized).toBe(true);
  });
});
