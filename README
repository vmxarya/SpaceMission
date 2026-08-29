# Orbital Forge

A space-exploration progression game built as a Telegram Mini App, taking players from
Earth to orbit and beyond. Players mine and craft materials, build and upgrade a rocket,
launch it, and deploy and grow a space station — with an on-chain layer (TON) planned
for astronaut NFTs, mission rewards, and airdrops.

> Status: early prototype. Core loop (mining → crafting → rocket build → launch → station)
> is playable but currently uses mocked/static data. On-chain features are not yet integrated.

---

## Game Overview

The game is being built in three phases:

| Phase | Focus |
|---|---|
| **Phase 1 — Mining & Crafting** | Gather resources (water, iron, fabric) and craft components. |
| **Phase 2 — Building the Rocket** | Use crafted components to construct and upgrade the rocket, launch pad, and space suit. |
| **Phase 3 — Launching & Deploying** | Complete mission-control checks, launch, deploy a space station, and grow it over time. |

**In-app screens (see `design.md` for full detail):**
- **Launch Pad** — main resource-gathering and rocket-building environment
- **Control Room** — pre-launch checks and launch authorization (unlocked after the pad is ready)
- **Space Station** — post-launch orbital habitat and expansion (unlocked after a successful launch)

**Planned monetization:**
- The core game loop stays free to play.
- Astronauts can optionally be minted as NFTs into the game's TON collection.
- Launch requires an astronaut (NFT or otherwise) and fuel/gas, which can be earned by
  playing or sped up with a paid boost.
- A referral system is planned from Phase 1 onward to help grow the player base early.

---

## Tech Stack

| Layer | Technology |
|---|---|
| App frontend | Expo + React Native + Expo Router (builds to Android, iOS, and Web) |
| Styling | NativeWind (Tailwind CSS for React Native) |
| Backend | Express + tRPC (type-safe API layer) |
| Database | Drizzle ORM + MySQL |
| Testing | Vitest |
| Package manager | pnpm |

---

## Prerequisites

Before running the project locally, install:

1. **Node.js** (LTS version) — https://nodejs.org
2. **pnpm** — install with `npm install -g pnpm`
3. **A MySQL database** — this can be a local MySQL install, or a free cloud instance
   (e.g. PlanetScale, Railway, Supabase) for easier setup
4. **Expo Go app** on your phone (optional, only needed to test on a physical device) —
   available on the App Store / Google Play

---

## Local Setup

```bash
# 1. Clone the repo (skip if you already have it locally)
git clone https://github.com/vmxarya/SpaceMission.git
cd SpaceMission

# 2. Install dependencies
pnpm install

# 3. Create your environment file
# Create a file named .env in the project root with your database connection string:
# DATABASE_URL="mysql://user:password@host:port/database_name"

# 4. Push the database schema
pnpm db:push

# 5. Start the app (runs backend server + Expo web/metro dev server together)
pnpm dev
```

Once running:
- **Web:** open the URL shown in the terminal (usually `http://localhost:8081`)
- **Mobile (Expo Go):** scan the QR code shown in the terminal with the Expo Go app
- **Android emulator:** run `pnpm android` in a separate terminal
- **iOS simulator (Mac only):** run `pnpm ios` in a separate terminal

---

## Other Useful Commands

| Command | What it does |
|---|---|
| `pnpm check` | Type-checks the project with TypeScript |
| `pnpm lint` | Runs the linter |
| `pnpm format` | Auto-formats code with Prettier |
| `pnpm test` | Runs the automated test suite (Vitest) |
| `pnpm build` | Builds the backend server for production |
| `pnpm qr` | Generates a QR code for opening the app on a device |

---

## Known Issues

- Space Station screen has known bugs that need investigation and fixing.
- Game data (tasks, resources, rewards) is currently mocked/static rather than dynamic.
- TON wallet connection, NFT minting, and on-chain rewards are not yet implemented.

---

## Roadmap

- [ ] Fix Space Station bugs
- [ ] Replace mocked/static game data with real dynamic state
- [ ] Integrate TON wallet connection
- [ ] Implement optional astronaut NFT minting
- [ ] Implement fuel/gas economy (earn by playing or paid boost)
- [ ] Build referral system
- [ ] Add paywall gate before the launch phase
- [ ] Post-launch: space station growth and expansion mechanics
- [ ] Future series: Mars colonization

---

## Design Reference

See [`design.md`](./design.md) for the full UI/UX design spec — screen layouts, color
palette, interaction rules, and game-state vocabulary.
