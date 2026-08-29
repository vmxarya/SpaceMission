# Orbital Forge — Mobile Interface Design

Orbital Forge is designed as a focused **portrait, one-handed** game experience. The player progresses from a grounded launch pad through mission control and into a space station by looting resources, manufacturing components, and completing gated construction objectives. The visual direction combines a dark near-future space dashboard with tactile 3D-style illustrated objects, high-contrast status readouts, and restrained motion that confirms every action.

## Screen List

| Screen or surface | Primary content and functionality |
|---|---|
| Launch Pad | A coastal launch installation with lootable resource nodes, the in-progress rocket, construction status, and a contextual objective queue. This is the main material-gathering and rocket-building environment. |
| Control Room | A mission-control environment showing system checks, pad telemetry, and launch authorization tasks. This tab is unlocked after the launch pad is prepared. |
| Space Station | An orbital habitat with station modules, mission rewards, and final expedition status. This tab is unlocked only after a successful launch. |
| Builder sheet | A bottom sheet opened from the central builder control. It contains the launch pad, rocket, and space-suit construction cards, material costs, prerequisite status, and a timed build/upgrade action. |
| Profile sheet | A compact profile panel opened from the upper-left portrait. It shows the commander identity, level, mission rank, controls help, and restart option. |
| Mission result overlay | A success overlay presented after launch authorization, celebrating the transition to the space station and issuing reward materials. |

## Mobile Layout

The top status cluster always places the interactive commander profile on the left and water, iron, and fabric readouts on the right. These values are bound to one shared game state so gathering, crafting, and rewards update consistently across all tabs. The active environment fills the center of the screen with a visual scene, a stage badge, and action cards positioned in the natural reach zone. The bottom navigation remains fixed with three large environment tabs, while the builder control floats directly above it at the center for easy thumb access.

The layout uses the following brand colors: **Void Navy `#071325`** for the game shell, **Orbit Blue `#42B8F4`** for interactive and informational UI, **Signal Gold `#FDBA58`** for objectives and crafting, **Ion Mint `#6DE0B4`** for completed states, and **Thruster Orange `#FF7043`** for launch energy and high-priority alerts. Dense text is avoided; every action card leads with a single goal and concise requirements.

## Key User Flows

| Flow | Steps |
|---|---|
| Gather and craft | Player enters Launch Pad → taps a loot node → receives water, iron, or fabric → opens Builder → chooses an eligible item → watches a 2–3 second fabrication animation → spends materials, gains progress, and receives a task reward. |
| Prepare the launch | Player builds the launch pad → fabricates the rocket engine, hull, and guidance core → assembles the space suit → unlocks Control Room → completes the listed safety checks. |
| Launch and arrive | Player completes Control Room checks → taps Launch Sequence → sees a timed launch animation and reward confirmation → Space Station unlocks → player can enter the orbital environment and complete station setup. |
| Review profile | Player taps commander portrait → sees commander information and help → can reset the local campaign state → dismisses the sheet with the close control. |

## Interaction and Motion Rules

Loot actions resolve immediately with a brief resource pulse. Fabrication actions lock only the chosen item for **2–3 seconds**, display a graphical progress bar and animated construction indicator, then atomically deduct resources and unlock the next task. Locked building cards state the missing prerequisite rather than presenting a dead control. The builder and profile surfaces close from their visible close buttons, from the dimmed backdrop, and after choosing a successful build action when appropriate. Completion rewards appear in the mission feed and update the shared inventory before any new prerequisite is evaluated.

## Game State Vocabulary

| Entity | Fields used in the game |
|---|---|
| Inventory | Water, iron, fabric, and mission credits. |
| Buildable item | ID, title, tier, material cost, prerequisite IDs, build duration, completion state, and reward. |
| Mission task | ID, instruction, completed state, unlock condition, and reward message. |
| Environment | Launch Pad, Control Room, or Space Station, with an unlock condition and active scene status. |
| Build job | Selected item, start time, duration, and whether construction is in progress. |

