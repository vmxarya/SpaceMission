import { z } from "zod";
import { getGameState, saveGameState } from "./db";
import { protectedProcedure, router } from "./_core/trpc";

// Mirrors GameState in lib/game-state.ts. Kept loose (numbers/booleans) so the
// client's richer types stay the single source of truth for game logic; this
// schema exists only to validate the shape of what gets persisted.
const gameStateSchema = z.object({
  inventory: z.object({
    water: z.number(),
    iron: z.number(),
    fabric: z.number(),
  }),
  built: z.record(z.string(), z.boolean()),
  checks: z.record(z.string(), z.boolean()),
  credits: z.number(),
  launchAuthorized: z.boolean(),
  launchComplete: z.boolean(),
  stationOnline: z.boolean(),
});

export const gameRouter = router({
  /**
   * Load the signed-in player's saved progress. Returns null if they have no
   * save yet (new player) so the client can fall back to initialGameState.
   */
  get: protectedProcedure.query(async ({ ctx }) => {
    const row = await getGameState(ctx.user.id);
    return row ? row.state : null;
  }),

  /**
   * Save the signed-in player's current progress. Called after meaningful
   * actions (loot, build complete, check complete, launch, station deploy)
   * rather than on every render.
   */
  save: protectedProcedure.input(gameStateSchema).mutation(async ({ ctx, input }) => {
    await saveGameState(ctx.user.id, input);
    return { success: true } as const;
  }),
});